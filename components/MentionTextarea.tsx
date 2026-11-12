"use client";

import * as React from "react";
import { FileText } from "lucide-react";

import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

interface MentionNotice {
  id: string;
  title: string;
}

export interface MentionTextareaProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  id?: string;
}

/**
 * A textarea where typing "@" opens a dropdown of past notices (WhatsApp-style).
 * Selecting one inserts a markdown link `[📌 Title](/notices/<id>)`, which renders
 * as an in-app link wherever the text is shown through the markdown renderer.
 */
export function MentionTextarea({
  value,
  onChange,
  placeholder,
  className,
  id,
}: MentionTextareaProps) {
  const ref = React.useRef<HTMLTextAreaElement>(null);
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [mentionStart, setMentionStart] = React.useState(-1);
  const [matches, setMatches] = React.useState<MentionNotice[]>([]);
  const [active, setActive] = React.useState(0);

  // Fetch matching notices whenever the dropdown is open / query changes.
  React.useEffect(() => {
    if (!open) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/notices/mentionable?q=${encodeURIComponent(query)}`,
          { signal: ctrl.signal }
        );
        if (res.ok) {
          const data = (await res.json()) as MentionNotice[];
          setMatches(Array.isArray(data) ? data : []);
          setActive(0);
        }
      } catch {
        /* ignore */
      }
    }, 160);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [open, query]);

  const detect = (text: string, caret: number) => {
    const upto = text.slice(0, caret);
    const at = upto.lastIndexOf("@");
    if (at === -1) {
      setOpen(false);
      return;
    }
    const before = at === 0 ? " " : upto[at - 1];
    const q = upto.slice(at + 1);
    if (!/\s/.test(before) || /\s/.test(q)) {
      setOpen(false);
      return;
    }
    setMentionStart(at);
    setQuery(q);
    setOpen(true);
  };

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const v = e.target.value;
    onChange(v);
    detect(v, e.target.selectionStart ?? v.length);
  };

  const select = (notice: MentionNotice) => {
    if (mentionStart < 0) return;
    const link = `[📌 ${notice.title}](/notices/${notice.id}) `;
    const newValue =
      value.slice(0, mentionStart) +
      link +
      value.slice(mentionStart + 1 + query.length);
    onChange(newValue);
    setOpen(false);
    const pos = mentionStart + link.length;
    requestAnimationFrame(() => {
      const el = ref.current;
      if (el) {
        el.focus();
        el.setSelectionRange(pos, pos);
      }
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (!open || matches.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, matches.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const idx = Math.min(active, matches.length - 1);
      select(matches[idx]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  const activeIdx = Math.min(active, Math.max(0, matches.length - 1));

  return (
    <div className="relative">
      <Textarea
        id={id}
        ref={ref}
        value={value}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        placeholder={placeholder}
        className={className}
      />
      {open && matches.length > 0 && (
        <div className="absolute left-0 right-0 z-50 mt-1 max-h-56 overflow-auto rounded-md border bg-popover p-1 shadow-md">
          <div className="px-2 py-1 text-xs text-muted-foreground">
            Tag a notice
          </div>
          {matches.map((n, i) => (
            <button
              key={n.id}
              type="button"
              // onMouseDown (not onClick) so the textarea doesn't blur first
              onMouseDown={(e) => {
                e.preventDefault();
                select(n);
              }}
              className={cn(
                "flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm",
                i === activeIdx ? "bg-accent" : "hover:bg-accent/60"
              )}
            >
              <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <span className="truncate">{n.title}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
