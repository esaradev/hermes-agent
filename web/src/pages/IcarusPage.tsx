import { Component, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  api,
  type WikiPage,
  type WikiPagesResponse,
  type WikiAskResponse,
} from "@/lib/api";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

class IcarusBoundary extends Component<
  { children: ReactNode },
  { error: Error | null }
> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error, info: unknown) {
    // surface to console for quick debugging
    console.error("IcarusPage crashed:", error, info);
  }
  render() {
    if (this.state.error) {
      return (
        <div className="border border-destructive/40 bg-destructive/5 p-4 font-courier text-xs">
          <div className="text-destructive mb-1">Icarus page crashed:</div>
          <pre className="whitespace-pre-wrap text-foreground/80">
            {this.state.error.message}
            {"\n\n"}
            {this.state.error.stack}
          </pre>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function IcarusPageWrapped() {
  return (
    <IcarusBoundary>
      <IcarusPageInner />
    </IcarusBoundary>
  );
}

const TYPE_ORDER = ["source", "entity", "topic", "index", "note"] as const;

function IcarusPageInner() {
  const [data, setData] = useState<WikiPagesResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);
  const [q, setQ] = useState("");

  const [askInput, setAskInput] = useState("");
  const [ask, setAsk] = useState<WikiAskResponse | null>(null);
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const d = await api.getWikiPages();
        if (active) {
          setData(d);
          setError(null);
        }
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : String(e));
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    const id = setInterval(load, 10000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, []);

  const pages = data?.pages ?? [];

  const filtered = useMemo(() => {
    if (!q.trim()) return pages;
    const needle = q.toLowerCase();
    return pages.filter(
      (p) =>
        (p.title ?? "").toLowerCase().includes(needle) ||
        (p.summary ?? "").toLowerCase().includes(needle) ||
        p.body.toLowerCase().includes(needle),
    );
  }, [pages, q]);

  const grouped = useMemo(() => {
    const g: Record<string, WikiPage[]> = {};
    filtered.forEach((p) => {
      const t = p.type ?? "note";
      (g[t] ||= []).push(p);
    });
    return g;
  }, [filtered]);

  const current =
    (selected ? pages.find((p) => p.path === selected) : filtered[0]) ?? null;

  const pagePaths = useMemo(() => new Set(pages.map((p) => p.path)), [pages]);

  if (loading) {
    return (
      <p className="font-courier text-xs text-muted-foreground">Loading wiki…</p>
    );
  }

  if (error) {
    const tokenPresent = typeof window !== "undefined" && !!window.__HERMES_SESSION_TOKEN__;
    return (
      <div className="max-w-2xl border border-border p-4 space-y-3">
        <div className="font-courier text-xs text-destructive">
          Cannot load wiki: {error}
        </div>
        <div className="font-courier text-xs text-muted-foreground space-y-1">
          <div>session token present in page: <code>{String(tokenPresent)}</code></div>
          <div>
            Icarus reads from <code>$FABRIC_DIR/wiki</code>.
          </div>
          <div>
            If the backend restarted after this tab loaded, close the tab and
            open a fresh one.
          </div>
        </div>
        <button
          onClick={() => window.location.reload()}
          className="border border-border px-3 py-1 font-courier text-xs hover:bg-foreground/5"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!data?.exists || pages.length === 0) {
    return (
      <div className="max-w-2xl border border-border p-4 font-courier text-xs text-muted-foreground space-y-2">
        <p>
          No wiki pages yet in <code>{data?.wiki_dir ?? "~/fabric/wiki"}</code>.
        </p>
        <p>
          Drop a file in <code>{data?.fabric_dir ?? "~/fabric"}/raw/inbox/</code>,
          then have an agent call <code>wiki_init</code> and{" "}
          <code>wiki_ingest</code>.
        </p>
      </div>
    );
  }

  const submitAsk = async () => {
    const question = askInput.trim();
    if (!question) return;
    setAsking(true);
    try {
      const r = await api.askWiki(question);
      setAsk(r);
    } catch (e) {
      setAsk({
        question,
        answer: "",
        citations: [],
        pages_considered: [],
        mode: "error",
        reason: e instanceof Error ? e.message : String(e),
      });
    } finally {
      setAsking(false);
    }
  };

  return (
    <div className="space-y-4">
      <AskPanel
        input={askInput}
        onInput={setAskInput}
        onSubmit={submitAsk}
        asking={asking}
        result={ask}
        paths={pagePaths}
        onNavigate={(p) => {
          setSelected(p);
          setAsk(null);
        }}
        onClear={() => {
          setAsk(null);
          setAskInput("");
        }}
      />

    <div className="grid grid-cols-[280px_1fr] gap-px bg-border">
      <div className="flex flex-col bg-background">
        <div className="border-b border-border p-2">
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search"
            className="h-8"
          />
        </div>
        <div className="flex-1 overflow-y-auto max-h-[76vh]">
          {TYPE_ORDER.map((t) => {
            const ps = grouped[t];
            if (!ps || ps.length === 0) return null;
            return (
              <div key={t}>
                <div className="sticky top-0 bg-background/95 backdrop-blur px-3 py-1 font-courier text-[0.7rem] tracking-[0.05em] text-muted-foreground">
                  {t}
                  <span className="ml-2 tabular-nums opacity-60">{ps.length}</span>
                </div>
                {ps.map((p) => (
                  <button
                    key={p.path}
                    onClick={() => setSelected(p.path)}
                    className={cn(
                      "block w-full px-3 py-1.5 text-left transition-colors",
                      "hover:bg-foreground/5",
                      current?.path === p.path && "bg-foreground/5",
                    )}
                  >
                    <div className="truncate font-courier text-sm text-foreground">
                      {p.title}
                    </div>
                  </button>
                ))}
              </div>
            );
          })}
          {filtered.length === 0 && (
            <div className="px-3 py-6 text-center font-courier text-xs text-muted-foreground">
              No match.
            </div>
          )}
        </div>
      </div>

      <div className="bg-background overflow-y-auto max-h-[calc(76vh+44px)]">
        {current ? (
          <PageView page={current} onNavigate={setSelected} pages={pages} />
        ) : (
          <p className="p-5 font-courier text-xs text-muted-foreground">
            Select a page.
          </p>
        )}
      </div>
    </div>
    </div>
  );
}

function AskPanel({
  input,
  onInput,
  onSubmit,
  asking,
  result,
  paths,
  onNavigate,
  onClear,
}: {
  input: string;
  onInput: (v: string) => void;
  onSubmit: () => void;
  asking: boolean;
  result: WikiAskResponse | null;
  paths: Set<string>;
  onNavigate: (p: string) => void;
  onClear: () => void;
}) {
  return (
    <div className="border border-border">
      <form
        className="flex items-stretch"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
      >
        <Input
          value={input}
          onChange={(e) => onInput(e.target.value)}
          placeholder="Ask the wiki…"
          className="h-10 border-0 bg-transparent text-sm"
          disabled={asking}
        />
        <button
          type="submit"
          disabled={asking || !input.trim()}
          className="border-l border-border px-4 font-courier text-xs uppercase tracking-[0.12em] text-foreground/80 hover:bg-foreground/5 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {asking ? "…" : "Ask"}
        </button>
        {result && (
          <button
            type="button"
            onClick={onClear}
            className="border-l border-border px-3 font-courier text-xs text-muted-foreground hover:text-foreground"
          >
            Clear
          </button>
        )}
      </form>

      {result && (
        <div className="border-t border-border p-4 space-y-3">
          <div className="font-courier text-xs text-muted-foreground">
            {result.reason}
          </div>

          {result.answer && (
            <div className="font-courier text-sm leading-7 text-foreground/90 max-w-prose">
              {renderMarkdown(result.answer, paths, onNavigate)}
            </div>
          )}

          {result.pages_considered.length > 0 && (
            <div>
              <div className="font-courier text-[0.7rem] text-muted-foreground mb-1">
                retrieved
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-1">
                {result.pages_considered.map((p) => (
                  <WikiLink
                    key={p}
                    target={p}
                    paths={paths}
                    onNavigate={onNavigate}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function PageView({
  page,
  onNavigate,
  pages,
}: {
  page: WikiPage;
  onNavigate: (p: string) => void;
  pages: WikiPage[];
}) {
  const paths = new Set(pages.map((p) => p.path));
  const mode = page.frontmatter.extraction_mode;
  const reason = page.frontmatter.extraction_reason;

  return (
    <article className="max-w-prose px-6 py-6">
      <div className="mb-5">
        <div className="font-courier text-[0.7rem] text-muted-foreground">
          {page.path}
        </div>
        <h1 className="mt-1 font-courier text-2xl font-bold text-foreground">
          {page.title}
        </h1>
        {page.summary && (
          <p className="mt-2 font-courier text-sm leading-6 text-foreground/80">
            {page.summary}
          </p>
        )}
        {mode && (
          <div className="mt-3 font-courier text-[0.7rem] text-muted-foreground">
            <span className="text-foreground/70">{mode}</span>
            {reason && <span className="opacity-70"> · {reason}</span>}
          </div>
        )}
      </div>

      <div className="font-courier text-sm leading-7 text-foreground/90">
        {renderMarkdown(page.body, paths, onNavigate)}
      </div>

      {page.frontmatter.sources && (
        <div className="mt-6 pt-4 border-t border-border">
          <div className="mb-2 font-courier text-[0.7rem] text-muted-foreground">
            sources
          </div>
          <div className="space-y-1">
            {extractLinks(page.frontmatter.sources).map((s) => (
              <WikiLink
                key={s}
                target={s}
                paths={paths}
                onNavigate={onNavigate}
                className="block"
              />
            ))}
          </div>
        </div>
      )}
    </article>
  );
}

function WikiLink({
  target,
  paths,
  onNavigate,
  className,
}: {
  target: string;
  paths: Set<string>;
  onNavigate: (p: string) => void;
  className?: string;
}) {
  const exists = paths.has(target);
  return (
    <button
      onClick={() => exists && onNavigate(target)}
      className={cn(
        "font-courier text-sm underline-offset-2 transition-colors",
        exists
          ? "text-foreground hover:underline"
          : "text-muted-foreground cursor-default",
        className,
      )}
    >
      {target}
    </button>
  );
}

function extractLinks(raw: string): string[] {
  const out: string[] = [];
  const re = /\[\[([^\]]+)\]\]/g;
  let m;
  while ((m = re.exec(raw)) !== null) out.push(m[1]);
  return out;
}

function renderMarkdown(
  body: string,
  paths: Set<string>,
  onNavigate: (p: string) => void,
) {
  const lines = body.split("\n");
  const out: React.ReactNode[] = [];
  let inList = false;
  let listItems: React.ReactNode[] = [];
  const flushList = (key: string) => {
    if (inList) {
      out.push(
        <ul key={key} className="my-3 ml-5 list-disc space-y-1">
          {listItems}
        </ul>,
      );
      inList = false;
      listItems = [];
    }
  };

  lines.forEach((line, i) => {
    const h = line.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      flushList(`l${i}`);
      const level = h[1].length;
      const text = h[2];
      const cls =
        level === 1
          ? "font-courier text-base font-bold mt-5 mb-2"
          : level === 2
            ? "font-courier text-sm font-bold mt-4 mb-1.5"
            : "font-courier text-sm font-bold mt-3 mb-1 text-muted-foreground";
      out.push(
        <div key={`h${i}`} className={cls}>
          {renderInline(text, paths, onNavigate)}
        </div>,
      );
      return;
    }
    const li = line.match(/^\s*[-*]\s+(.*)$/);
    if (li) {
      inList = true;
      listItems.push(
        <li key={`li${i}`}>{renderInline(li[1], paths, onNavigate)}</li>,
      );
      return;
    }
    if (!line.trim()) {
      flushList(`l${i}`);
      return;
    }
    flushList(`l${i}`);
    out.push(
      <p key={`p${i}`} className="my-2">
        {renderInline(line, paths, onNavigate)}
      </p>,
    );
  });
  flushList("end");
  return out;
}

function renderInline(
  text: string,
  paths: Set<string>,
  onNavigate: (p: string) => void,
): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const re = /\[\[([^\]]+)\]\]|\*\*([^*]+)\*\*|`([^`]+)`/g;
  let last = 0;
  let m;
  let idx = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    if (m[1]) {
      parts.push(
        <WikiLink
          key={`k${idx++}`}
          target={m[1]}
          paths={paths}
          onNavigate={onNavigate}
        />,
      );
    } else if (m[2]) {
      parts.push(
        <strong key={`k${idx++}`} className="text-foreground">
          {m[2]}
        </strong>,
      );
    } else if (m[3]) {
      parts.push(
        <code key={`k${idx++}`} className="font-courier text-[0.85em]">
          {m[3]}
        </code>,
      );
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}
