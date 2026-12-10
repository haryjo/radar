"use client";

import clsx from "clsx";
import { ArrowUp, ArrowUpRight, Bookmark, BookmarkCheck, History, MessageSquarePlus, Radar, Sparkles, Target, Trash2, Wrench, X, Zap } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChatIllustration } from "@/components/illustrations";
import { Markdown } from "@/components/markdown";
import { PageHeader } from "@/components/ui";
import { api, streamSSE, type ChatDetail, type ChatExpress, type ChatSummary, type ChatTool, type ExpressOffer, type SearchLogEntry } from "@/lib/api";
import { relativeTime } from "@/lib/format";
import { useToast } from "@/components/toast";
import { safeUrl } from "@/lib/safe-url";

interface Message {
  role: "user" | "assistant";
  content: string;
  tools: ChatTool[];
  error?: string;
  express?: ChatExpress;
}

type ChatEvent =
  | { type: "token"; content: string }
  | { type: "tool_call"; name: string; args: Record<string, unknown> }
  | { type: "tool_result"; name: string; preview: string }
  | { type: "error"; message: string }
  | { type: "offers"; offers: ExpressOffer[]; sources: SearchLogEntry[]; total_found: number; duration_s: number }
  | { type: "done" };

const SUGGESTIONS = [
  { icon: Zap, text: "Cherche maintenant des offres de téléconseiller ou de service client à Antananarivo" },
  { icon: Sparkles, text: "Quelles sont mes meilleures nouvelles offres ?" },
  { icon: Target, text: "Cherche des postes de développeur web à Antananarivo ou en télétravail" },
  { icon: Zap, text: "Trouve des offres en télétravail ouvertes aux francophones débutants" },
];

const newThreadId = () => `web-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
const LAST_THREAD = "radar:last-chat";

export default function AssistantPage() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [threadId, setThreadId] = useState(newThreadId);
  const [chats, setChats] = useState<ChatSummary[] | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);
  const toast = useToast();

  const loadChats = useCallback(() => {
    api<ChatSummary[]>("/api/chats?limit=60").then(setChats).catch(() => setChats([]));
  }, []);

  const openChat = useCallback(async (id: string) => {
    try {
      const chat = await api<ChatDetail>(`/api/chats/${encodeURIComponent(id)}`);
      setThreadId(chat.id);
      setMessages(chat.messages.map((m) => ({ role: m.role, content: m.content, tools: m.tools ?? [],
        error: m.error ?? undefined, express: m.express ?? undefined })));
      setHistoryOpen(false);
      try { localStorage.setItem(LAST_THREAD, chat.id); } catch { /* stockage indisponible */ }
    } catch {
      try { localStorage.removeItem(LAST_THREAD); } catch { /* stockage indisponible */ }
    }
  }, []);

  // Au chargement : liste des conversations, reprise de la dernière, et question préremplie (?q=)
  useEffect(() => {
    loadChats();
    const q = new URLSearchParams(window.location.search).get("q");
    if (q) {
      setInput(q.slice(0, 4000));
      return;
    }
    let last: string | null = null;
    try { last = localStorage.getItem(LAST_THREAD); } catch { /* stockage indisponible */ }
    if (last) openChat(last);
  }, [loadChats, openChat]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  function newChat() {
    if (busy) return;
    setThreadId(newThreadId());
    setMessages([]);
    setHistoryOpen(false);
    try { localStorage.removeItem(LAST_THREAD); } catch { /* stockage indisponible */ }
  }

  async function removeChat(id: string) {
    try {
      await api(`/api/chats/${encodeURIComponent(id)}`, { method: "DELETE" });
      setChats((all) => all?.filter((c) => c.id !== id) ?? null);
      if (id === threadId) newChat();
      toast("Conversation supprimée.");
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }

  function patchLast(update: (m: Message) => Message) {
    setMessages((prev) => [...prev.slice(0, -1), update(prev[prev.length - 1])]);
  }

  async function send(text: string) {
    if (!text.trim() || busy) return;
    setInput("");
    setBusy(true);
    setMessages((prev) => [...prev, { role: "user", content: text, tools: [] }, { role: "assistant", content: "", tools: [] }]);
    try { localStorage.setItem(LAST_THREAD, threadId); } catch { /* stockage indisponible */ }
    try {
      await streamSSE<ChatEvent>("/api/chat", (event) => {
        if (event.type === "token") patchLast((m) => ({ ...m, content: (m.content + event.content).replace(/^\s+/, "") }));
        if (event.type === "tool_call") patchLast((m) => ({ ...m, tools: [...m.tools, { name: event.name, detail: Object.values(event.args ?? {}).join(", ") }] }));
        if (event.type === "error") patchLast((m) => ({ ...m, error: event.message }));
        if (event.type === "offers") {
          patchLast((m) => ({ ...m, express: { offers: event.offers, sources: event.sources, total: event.total_found, duration: event.duration_s } }));
        }
      }, { method: "POST", body: JSON.stringify({ message: text, thread_id: threadId }) });
    } catch (e) {
      patchLast((m) => ({ ...m, error: (e as Error).message }));
    } finally {
      setBusy(false);
      loadChats();
    }
  }

  const history = (
    <ChatHistory chats={chats} current={threadId} busy={busy} onOpen={openChat} onNew={newChat} onDelete={removeChat} />
  );

  return (
    <div className="mx-auto flex h-[calc(100dvh-8rem)] max-w-5xl gap-6 md:h-[calc(100dvh-5rem)]">
      <aside className="hidden w-60 shrink-0 flex-col lg:flex">{history}</aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <PageHeader
          eyebrow="Agent"
          title="Assistant"
          description="L'agent choisit lui-même ses outils : recherche web, lecture de page, profil et serveur MCP."
          actions={
            <div className="flex gap-1.5 lg:hidden">
              <button onClick={() => setHistoryOpen(true)} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 text-[13px] text-muted hover:text-ink">
                <History className="size-4" />Historique
              </button>
              <button onClick={newChat} disabled={busy} className="grid size-8 place-items-center rounded-lg border border-line bg-surface text-muted hover:text-ink" title="Nouvelle conversation">
                <MessageSquarePlus className="size-4" />
              </button>
            </div>
          }
        />

        {historyOpen && createPortal(
          <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Historique des conversations">
            <button className="absolute inset-0 bg-ink/30 backdrop-blur-sm" onClick={() => setHistoryOpen(false)} aria-label="Fermer" />
            <div className="relative flex h-full w-72 max-w-[85vw] flex-col border-r border-line bg-canvas p-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-sm font-semibold">Conversations</span>
                <button onClick={() => setHistoryOpen(false)} className="grid size-7 place-items-center rounded-md text-muted hover:bg-ink/5" aria-label="Fermer">
                  <X className="size-4" />
                </button>
              </div>
              {history}
            </div>
          </div>,
          document.body,
        )}

        <div className="scroll-thin -mx-2 flex-1 space-y-6 overflow-y-auto px-2 pb-6">
          {messages.length === 0 && (
            <div className="flex flex-col items-center pt-6 text-center">
              <ChatIllustration className="w-36" />
              <p className="mt-4 font-medium">Que veux-tu savoir sur tes offres ?</p>
              <div className="mt-6 grid w-full gap-2 sm:grid-cols-2">
                {SUGGESTIONS.map(({ icon: Icon, text }) => (
                  <button
                    key={text}
                    onClick={() => send(text)}
                    className="group rounded-2xl border border-line bg-surface p-4 text-left text-[13px] text-muted shadow-card transition-all hover:-translate-y-0.5 hover:border-ink/15 hover:text-ink"
                  >
                    <Icon className="mb-2 size-4 text-accent" />
                    {text}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m, i) => (
            <div key={i} className={clsx("animate-fade-in flex gap-3", m.role === "user" && "justify-end")}>
              {m.role === "assistant" && (
                <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-ink text-canvas"><Radar className="size-3.5" /></span>
              )}
              {m.role === "user" ? (
                <p className="max-w-[80%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-ink px-4 py-2.5 text-sm text-canvas">{m.content}</p>
              ) : (
                <div className="min-w-0 max-w-[90%] space-y-2 pt-0.5">
                  {m.tools.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {m.tools.map((t, j) => (
                        <span key={j} className="inline-flex max-w-full items-center gap-1.5 truncate rounded-full border border-line bg-surface px-2.5 py-1 font-mono text-[11px] text-muted">
                          <Wrench className="size-3 shrink-0 text-accent" />{t.name}{t.detail && <span className="truncate opacity-70">· {t.detail.slice(0, 48)}</span>}
                        </span>
                      ))}
                    </div>
                  )}
                  {m.express && <ExpressResults {...m.express} />}
                  {m.content ? (
                    <Markdown>{m.content}</Markdown>
                  ) : (
                    busy && i === messages.length - 1 && !m.error && (
                      <div className="flex gap-1 py-2">
                        {[0, 1, 2].map((d) => <span key={d} className="size-1.5 animate-bounce rounded-full bg-muted" style={{ animationDelay: `${d * 0.15}s` }} />)}
                      </div>
                    )
                  )}
                  {m.error && <p className="rounded-lg bg-danger/8 px-3 py-2 text-sm text-danger">{m.error}</p>}
                </div>
              )}
            </div>
          ))}
          <div ref={bottom} />
        </div>

        <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="relative">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input); } }}
            rows={1}
            placeholder="Pose une question sur tes offres…"
            className="block w-full resize-none rounded-2xl border border-line bg-surface py-3.5 pl-4 pr-14 text-sm shadow-card outline-none transition-colors focus:border-accent"
          />
          <button type="submit" disabled={busy || !input.trim()} className="absolute bottom-2.5 right-2.5 grid size-8 place-items-center rounded-xl bg-ink text-canvas transition-opacity disabled:opacity-25">
            <ArrowUp className="size-4" />
          </button>
        </form>
      </div>
    </div>
  );
}


/** Liste des conversations passées : reprise d'un fil, suppression, nouvelle conversation. */
function ChatHistory({ chats, current, busy, onOpen, onNew, onDelete }: {
  chats: ChatSummary[] | null;
  current: string;
  busy: boolean;
  onOpen: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <button
        onClick={onNew}
        disabled={busy}
        className="mb-4 inline-flex h-9 items-center justify-center gap-2 rounded-xl bg-ink text-[13px] font-medium text-canvas transition-opacity disabled:opacity-40"
      >
        <MessageSquarePlus className="size-4" />Nouvelle conversation
      </button>
      <p className="mb-2 px-1 text-[11px] font-medium uppercase tracking-wider text-muted">Historique</p>
      <div className="scroll-thin -mx-1 flex-1 overflow-y-auto px-1">
        {chats === null && <p className="px-1 text-[12px] text-muted">Chargement…</p>}
        {chats?.length === 0 && <p className="px-1 text-[12px] leading-relaxed text-muted">Tes conversations apparaîtront ici.</p>}
        <ul className="space-y-0.5">
          {chats?.map((chat) => (
            <li key={chat.id} className="group relative">
              <button
                onClick={() => onOpen(chat.id)}
                disabled={busy}
                className={clsx(
                  "block w-full rounded-lg px-2.5 py-2 pr-8 text-left transition-colors",
                  chat.id === current ? "bg-ink/[0.07]" : "hover:bg-ink/[0.04]",
                )}
              >
                <span className={clsx("line-clamp-2 text-[13px] leading-snug", chat.id === current ? "font-medium text-ink" : "text-ink/80")}>{chat.title}</span>
                <span className="mt-0.5 block text-[11px] text-muted">{relativeTime(chat.updated_at)}</span>
              </button>
              <button
                onClick={() => onDelete(chat.id)}
                disabled={busy}
                className="absolute right-1.5 top-2 grid size-6 place-items-center rounded-md text-muted opacity-0 transition-opacity hover:bg-danger/10 hover:text-danger focus:opacity-100 group-hover:opacity-100"
                title="Supprimer la conversation"
                aria-label={`Supprimer « ${chat.title} »`}
              >
                <Trash2 className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}


const SOURCE_LABEL: Record<string, string> = {
  web: "Web", jsonld: "Web", jobicy: "Jobicy", arbeitnow: "Arbeitnow", remoteok: "Remote OK", himalayas: "Himalayas",
};

/** Résultats de la recherche express : cartes notées, sources consultées, sauvegarde en un clic. */
function ExpressResults({ offers, sources, total, duration }: { offers: ExpressOffer[]; sources: SearchLogEntry[]; total: number; duration: number }) {
  const toast = useToast();
  const [saved, setSaved] = useState<Record<string, boolean>>({});

  async function save(offer: ExpressOffer) {
    try {
      await api("/api/offers", {
        method: "POST",
        body: JSON.stringify({ ...offer, reasons: offer.reason ? [offer.reason] : [], source: offer.source, query: "recherche express" }),
      });
      setSaved((s) => ({ ...s, [offer.url]: true }));
      toast("Offre ajoutée à tes offres (veille « assistant »).");
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }

  return (
    <div className="space-y-2">
      <p className="text-[12px] text-muted">
        {total} résultats en {duration} s · sources :{" "}
        {sources.map((src, i) => (
          <span key={src.source} className={src.error ? "text-danger" : undefined} title={src.error ?? undefined}>
            {i > 0 && ", "}{src.label} ({src.error ? "échec" : src.count})
          </span>
        ))}
      </p>
      <ul className="grid gap-2 sm:grid-cols-2">
        {offers.slice(0, 8).map((o) => (
          <li key={o.url} className="flex flex-col rounded-xl border border-line bg-surface p-3">
            <div className="flex items-start gap-2.5">
              <span className={`grid size-8 shrink-0 place-items-center rounded-lg text-[12px] font-semibold tabular-nums ${o.score >= 70 ? "bg-success/12 text-success" : o.score >= 50 ? "bg-accent-soft text-accent" : "bg-ink/[0.06] text-muted"}`}>
                {o.score}
              </span>
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 text-[13px] font-medium leading-snug">{o.title}</p>
                <p className="truncate text-[11px] text-muted">{[o.company, o.location, SOURCE_LABEL[o.source] ?? o.source].filter(Boolean).join(" · ")}</p>
              </div>
            </div>
            {o.reason && <p className="mt-2 line-clamp-2 text-[12px] text-ink/75">{o.reason}</p>}
            <div className="mt-auto flex gap-1.5 pt-2.5">
              <a href={safeUrl(o.url)} target="_blank" rel="noopener noreferrer" className="inline-flex h-7 items-center gap-1 rounded-md bg-accent-soft px-2 text-[12px] font-medium text-accent">
                <ArrowUpRight className="size-3.5" />Ouvrir
              </a>
              <button onClick={() => save(o)} disabled={saved[o.url]} className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[12px] text-muted hover:bg-ink/5 hover:text-ink disabled:text-success">
                {saved[o.url] ? <BookmarkCheck className="size-3.5" /> : <Bookmark className="size-3.5" />}
                {saved[o.url] ? "Gardée" : "Garder"}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
