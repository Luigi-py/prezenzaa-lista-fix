"use client";

import * as React from "react";
import { Moon, Sun, Monitor } from "lucide-react";
import { useTheme } from "next-themes";

export function ThemeToggle() {
  const { setTheme, theme } = useTheme();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const activeTheme = mounted ? theme : undefined;

  return (
    <div className="flex gap-1 bg-gray-100 dark:bg-gray-800 p-1 rounded-full border border-gray-200 dark:border-gray-700">
      <button
        onClick={() => setTheme("light")}
        aria-pressed={activeTheme === "light"}
        className={`p-2 rounded-full transition-colors ${activeTheme === 'light' ? 'bg-white dark:bg-gray-600 text-yellow-500 shadow-sm' : 'text-gray-500 hover:text-gray-900 dark:hover:text-gray-300'}`}
        title="Modo Claro"
      >
        <Sun className="w-4 h-4" />
      </button>
      <button
        onClick={() => setTheme("dark")}
        aria-pressed={activeTheme === "dark"}
        className={`p-2 rounded-full transition-colors ${activeTheme === 'dark' ? 'bg-white dark:bg-gray-600 text-blue-500 shadow-sm' : 'text-gray-500 hover:text-gray-900 dark:hover:text-gray-300'}`}
        title="Modo Escuro"
      >
        <Moon className="w-4 h-4" />
      </button>
      <button
        onClick={() => setTheme("system")}
        aria-pressed={activeTheme === "system"}
        className={`p-2 rounded-full transition-colors ${activeTheme === 'system' ? 'bg-white dark:bg-gray-600 text-purple-500 shadow-sm' : 'text-gray-500 hover:text-gray-900 dark:hover:text-gray-300'}`}
        title="Sistema"
      >
        <Monitor className="w-4 h-4" />
      </button>
    </div>
  );
}
