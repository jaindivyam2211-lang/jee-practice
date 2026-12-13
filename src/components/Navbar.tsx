'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { BarChart2, BookMarked, BookOpen, Library, LogIn, LogOut, Menu, Moon, Sun, X } from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';
import { useTheme } from './ThemeProvider';

const LINKS = [
  { href: '/', label: 'Subjects' },
  { href: '/books', label: 'Books', Icon: Library },
  { href: '/tests', label: 'Tests' },
  { href: '/mistakes', label: 'Mistake Notebook', Icon: BookMarked },
  { href: '/analysis', label: 'Analysis', Icon: BarChart2 },
  { href: '/pricing', label: 'Pricing' },
];

function isActive(pathname: string, href: string) {
  if (href === '/') return pathname === '/' || pathname.startsWith('/subjects');
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function Navbar() {
  const pathname = usePathname();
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

  useEffect(() => setMenuOpen(false), [pathname]);

  const handleSignOut = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    setMenuOpen(false);
    router.push('/');
    router.refresh();
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/85 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/85">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="group flex shrink-0 items-center gap-2 text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100"
        >
          <BookOpen className="h-4 w-4 text-sky-600 transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-110 dark:text-sky-400" />
          <span className="hidden sm:inline">JEE Main 2027 Practice</span>
          <span className="sm:hidden">JEE 2027</span>
        </Link>

        <nav className="hidden items-center gap-4 text-sm text-slate-600 md:flex dark:text-slate-300">
          {LINKS.map(({ href, label, Icon }) => (
            <Link
              key={href}
              href={href}
              data-active={isActive(pathname, href)}
              aria-current={isActive(pathname, href) ? 'page' : undefined}
              className="nav-underline flex items-center gap-1.5 whitespace-nowrap transition-colors hover:text-sky-700 data-[active=true]:font-medium data-[active=true]:text-slate-900 dark:hover:text-sky-300 dark:data-[active=true]:text-white"
            >
              {Icon && <Icon className="h-4 w-4 shrink-0" />}
              <span>{label}</span>
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle dark mode"
            className="rounded-lg border border-slate-200 p-2 text-slate-600 transition-colors hover:border-sky-400 hover:text-sky-700 dark:border-slate-800 dark:text-slate-300 dark:hover:border-sky-700 dark:hover:text-sky-300"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {user ? (
            <div className="hidden items-center gap-2 sm:flex">
              <span className="hidden max-w-[150px] truncate text-xs text-slate-500 xl:inline dark:text-slate-400">
                {user.email}
              </span>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:border-slate-400 dark:border-slate-800 dark:text-slate-200 dark:hover:border-slate-600"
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
            aria-expanded={menuOpen}
            className="rounded-lg border border-slate-200 p-2 text-slate-600 md:hidden dark:border-slate-800 dark:text-slate-300"
          >
            {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-4 md:hidden dark:border-slate-800 dark:bg-slate-950">
          <div className="flex flex-col gap-1 text-sm text-slate-700 dark:text-slate-200">
            {LINKS.map(({ href, label, Icon }) => (
              <Link
                key={href}
                href={href}
                className="flex items-center gap-2 rounded-lg px-2 py-2 transition-colors hover:bg-slate-100 data-[active=true]:bg-slate-100 data-[active=true]:font-medium dark:hover:bg-slate-900 dark:data-[active=true]:bg-slate-900"
                data-active={isActive(pathname, href)}
              >
                {Icon && <Icon className="h-4 w-4" />}
                {label}
              </Link>
            ))}
            {user ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="mt-1 border-t border-slate-200 px-2 pt-3 text-left font-medium dark:border-slate-800"
              >
                Sign out ({user.email})
              </button>
            ) : (
              <Link href="/login" className="mt-1 border-t border-slate-200 px-2 pt-3 font-medium text-sky-600 dark:border-slate-800 dark:text-sky-400">
                Sign in
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
