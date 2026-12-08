import { useEffect } from "react";

const DEVTOOLS_SHIFT_KEYS = new Set(["i", "j", "c", "k"]);
const MAC_ALT_KEYS = new Set(["i", "j", "c", "k", "u"]);

function isBlockedDevToolsShortcut(e: KeyboardEvent): boolean {
  const key = e.key?.toLowerCase();
  if (!key) return false;

  // F12 (Windows / Linux / macOS)
  if (e.key === "F12") return true;

  // Windows & Linux: Ctrl+Shift+I/J/C/K and Ctrl+U
  if (e.ctrlKey && !e.metaKey && !e.altKey) {
    if (e.shiftKey && DEVTOOLS_SHIFT_KEYS.has(key)) return true;
    if (!e.shiftKey && key === "u") return true;
  }

  // macOS: Cmd+Option+I/J/C/K/U, Cmd+Shift+C, Cmd+U
  if (e.metaKey && !e.ctrlKey) {
    if (e.altKey && !e.shiftKey && MAC_ALT_KEYS.has(key)) return true;
    if (e.shiftKey && !e.altKey && key === "c") return true;
    if (!e.altKey && !e.shiftKey && key === "u") return true;
  }

  return false;
}

/**
 * Global UI deterrence layer: suppresses the default context menu and common
 * DevTools / View Source keyboard shortcuts without interfering with form inputs,
 * text editing, or accessibility navigation.
 *
 * Note: Client-side deterrence is not a security boundary; all sensitive data and
 * authorization checks remain enforced on the Supabase backend.
 */
export function useDevToolsDeterrence() {
  useEffect(() => {
    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isBlockedDevToolsShortcut(e)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    document.addEventListener("contextmenu", onContextMenu);
    document.addEventListener("keydown", onKeyDown, true);

    return () => {
      document.removeEventListener("contextmenu", onContextMenu);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, []);
}
