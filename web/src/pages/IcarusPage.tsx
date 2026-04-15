import { useEffect, useMemo, useState } from "react";
import { BookOpen, FileText, FolderOpen, Search, Tag, Users } from "lucide-react";
import { api, type WikiPage, type WikiPagesResponse } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const TYPE_ORDER = ["source", "entity", "topic", "index", "note"] as const;

const TYPE_ICONS: Record<string, typeof FileText> = {
  source: FolderOpen,
  entity: Users,
  topic: Tag,
  index: BookOpen,
  note: FileText,
};

const MODE_VARIANTS: Record<
  string,
  "default" | "secondary" | "destructive" | "outline" | "success" | "warning"
> = {
  llm: "success",
  heuristic: "outline",
  "heuristic-no-key": "outline",
  "heuristic-fallback": "warning",
};

export default function IcarusPage() {
  const [data, setData] = useState<WikiPagesResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);
  const [q, setQ] = useState("");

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

  const sourceCount = pages.filter((p) => p.type === "source").length;

  if (loading) {
    return <p className="font-display text-xs text-muted-foreground">Loading wiki…</p>;
  }

  if (error) {
    return (
      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>Icarus</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="font-display text-xs text-destructive">{error}</p>
          <p className="mt-2 font-courier text-xs text-muted-foreground">
            The Icarus wiki view reads from $FABRIC_DIR/wiki. Confirm the dashboard
            was launched with access to that directory.
          </p>
        </CardContent>
      </Card>
    );
  }

  if (!data?.exists || pages.length === 0) {
    return (
      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>Icarus — no wiki yet</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <p className="font-display text-xs text-muted-foreground">
            Looking in <code className="font-courier">{data?.wiki_dir ?? "~/fabric/wiki"}</code>.
          </p>
          <p className="font-courier text-xs text-muted-foreground">
            Drop a source into <code>{data?.fabric_dir ?? "~/fabric"}/raw/inbox/</code>,
            then have an agent call <code>wiki_init</code> and <code>wiki_ingest</code>.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        <StatCard label="Pages" value={String(pages.length)} />
        <StatCard label="Sources" value={String(sourceCount)} />
        <StatCard label="Wiki dir" value={shortPath(data.wiki_dir)} mono />
      </div>

      <div className="grid grid-cols-[320px_1fr] gap-4">
        <Card className="overflow-hidden">
          <div className="p-2 border-b border-border">
            <div className="relative">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search pages"
                className="h-8 pl-7"
              />
            </div>
          </div>
          <div className="max-h-[70vh] overflow-y-auto">
            {TYPE_ORDER.map((t) => {
              const ps = grouped[t];
              if (!ps || ps.length === 0) return null;
              const Icon = TYPE_ICONS[t] ?? FileText;
              return (
                <div key={t}>
                  <div className="flex items-center gap-1.5 border-y border-border bg-secondary/40 px-3 py-1.5 font-display text-[0.65rem] uppercase tracking-[0.12em] text-muted-foreground">
                    <Icon className="h-3 w-3" />
                    {t}s
                    <span className="ml-auto font-courier tabular-nums text-foreground/60">
                      {ps.length}
                    </span>
                  </div>
                  {ps.map((p) => (
                    <button
                      key={p.path}
                      onClick={() => setSelected(p.path)}
                      className={cn(
                        "w-full border-b border-border px-3 py-2 text-left transition-colors hover:bg-foreground/5",
                        current?.path === p.path && "bg-foreground/5",
                      )}
                    >
                      <div className="truncate font-display text-xs text-foreground">
                        {p.title}
                      </div>
                      {p.summary && (
                        <div className="mt-0.5 truncate font-courier text-[0.7rem] text-muted-foreground">
                          {p.summary}
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              );
            })}
            {filtered.length === 0 && (
              <div className="px-3 py-6 text-center font-display text-xs text-muted-foreground">
                No pages match.
              </div>
            )}
          </div>
        </Card>

        <Card className="max-h-[calc(70vh+44px)] overflow-y-auto p-5">
          {current ? (
            <PageView page={current} onNavigate={setSelected} pages={pages} />
          ) : (
            <p className="font-display text-xs text-muted-foreground">Select a page.</p>
          )}
        </Card>
      </div>
    </div>
  );
}

function StatCard({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <Card>
      <CardContent className="p-3">
        <div className="font-display text-[0.65rem] uppercase tracking-[0.12em] text-muted-foreground">
          {label}
        </div>
        <div
          className={cn(
            "mt-1 truncate text-lg font-bold tabular-nums text-foreground",
            mono && "font-courier text-sm",
          )}
          title={value}
        >
          {value}
        </div>
      </CardContent>
    </Card>
  );
}

function shortPath(p: string): string {
  const home = "/Users/";
  if (p.startsWith(home)) {
    const rest = p.slice(home.length);
    const slash = rest.indexOf("/");
    return slash >= 0 ? `~${rest.slice(slash)}` : p;
  }
  return p;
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
  const modeReason = page.frontmatter.extraction_reason;
  const modeVariant: "default" | "secondary" | "destructive" | "outline" | "success" | "warning" =
    (mode ? MODE_VARIANTS[mode] : undefined) ?? "outline";

  return (
    <article className="space-y-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-expanded text-lg font-bold tracking-[0.04em] text-foreground">
          {page.title}
        </h2>
        <div className="flex items-center gap-2">
          {mode && (
            <Badge
              variant={modeVariant}
              title={modeReason ? `Extraction: ${modeReason}` : undefined}
            >
              {mode}
            </Badge>
          )}
          {page.type && <Badge variant="outline">{page.type}</Badge>}
        </div>
      </div>

      {page.summary && (
        <p className="font-courier text-sm text-foreground/80">{page.summary}</p>
      )}

      {modeReason && (
        <p className="font-courier text-xs text-muted-foreground">{modeReason}</p>
      )}

      <div className="prose-wiki font-courier text-sm leading-6">
        {renderMarkdown(page.body, paths, onNavigate)}
      </div>

      {page.frontmatter.sources && (
        <div className="border-t border-border pt-3">
          <div className="mb-2 font-display text-[0.65rem] uppercase tracking-[0.12em] text-muted-foreground">
            Sources
          </div>
          <div className="flex flex-wrap gap-2">
            {extractLinks(page.frontmatter.sources).map((s) => (
              <button
                key={s}
                onClick={() => paths.has(s) && onNavigate(s)}
                className={cn(
                  "border px-2 py-0.5 font-courier text-xs transition-colors",
                  paths.has(s)
                    ? "border-foreground/30 text-foreground hover:bg-foreground/10"
                    : "cursor-default border-border text-muted-foreground opacity-60",
                )}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      )}
    </article>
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
        <ul key={key} className="my-2 ml-5 list-disc space-y-1">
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
          ? "font-expanded text-base font-bold mt-4 mb-2 tracking-[0.04em]"
          : level === 2
            ? "font-expanded text-sm font-bold mt-3 mb-1 tracking-[0.04em]"
            : "font-display text-xs font-bold mt-2 mb-1 uppercase tracking-[0.12em] text-muted-foreground";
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
      const target = m[1];
      const exists = paths.has(target);
      parts.push(
        <button
          key={`k${idx++}`}
          onClick={() => exists && onNavigate(target)}
          className={cn(
            "px-1 font-courier text-xs transition-colors",
            exists
              ? "text-foreground underline decoration-foreground/30 underline-offset-2 hover:bg-foreground/10"
              : "cursor-default text-muted-foreground opacity-60",
          )}
        >
          {target}
        </button>,
      );
    } else if (m[2]) {
      parts.push(<strong key={`k${idx++}`}>{m[2]}</strong>);
    } else if (m[3]) {
      parts.push(
        <code
          key={`k${idx++}`}
          className="bg-foreground/5 px-1 font-courier text-xs"
        >
          {m[3]}
        </code>,
      );
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}
