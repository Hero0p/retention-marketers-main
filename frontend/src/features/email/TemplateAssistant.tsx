import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ArrowUp, Bot, Loader2, Sparkles } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Select, Textarea } from "../../components/ui/input";
import { getErrorMessage } from "../../lib/errors";
import { cn } from "@/lib/utils";
import { emailApi } from "./api";
import type { ChatTurn, EmailDraft, EmailTemplateInput, TemplatePresets } from "./types";

const SUGGESTIONS = [
  "New winter collection launch for our clothing brand: wool coats and knitwear, early access for existing customers.",
  "Diwali sale: 20% off everything for our loyal customers, ends this Sunday. Warm, festive tone.",
  "Win-back email for customers who haven't ordered in 3 months, with a 15% comeback discount.",
  "Thank-you email after a purchase, asking for a review and offering 10% off with code THANKS10.",
];

interface UiTurn {
  role: "user" | "assistant";
  text: string; // what the chat shows
  draft?: EmailDraft; // assistant turns carry the draft they produced
  error?: boolean;
}

const asJson = (t: EmailTemplateInput) => JSON.stringify({ name: t.name, subject: t.subject, body_html: t.body_html });

/**
 * Chat with the AI (Groq or Claude) to write a template. Every draft is applied to the editor via
 * `onDraft`; follow-up messages revise the *current* editor content, including
 * any manual edits.
 */
export default function TemplateAssistant({
  current,
  onDraft,
  disabledReason,
}: {
  current: EmailTemplateInput;
  onDraft: (draft: EmailDraft) => void;
  disabledReason?: string | null;
}) {
  const [turns, setTurns] = useState<UiTurn[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [presets, setPresets] = useState<TemplatePresets | null>(null);
  const [industry, setIndustry] = useState(""); // "" = use the brand kit's industry
  const [goal, setGoal] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    emailApi.getPresets().then(setPresets, () => undefined);
    // Default the industry to the one saved in the brand kit.
    emailApi.getBrandKit().then((k) => k.industry && setIndustry((cur) => cur || k.industry!), () => undefined);
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [turns, busy]);

  const send = async (text: string) => {
    const request = text.trim();
    if (!request || busy) return;

    // History for the API: user requests + previous drafts (as JSON).
    const history: ChatTurn[] = [];
    for (const t of turns) {
      if (t.error) continue;
      if (t.role === "user") history.push({ role: "user", content: t.text });
      else if (t.draft) history.push({ role: "assistant", content: asJson(t.draft) });
    }
    // Drop a trailing user turn that never got an answer (e.g. after an error).
    while (history.length && history[history.length - 1].role === "user") history.pop();

    // If the editor holds something the assistant hasn't seen (manual edits, or an
    // existing template), show it the current version so it revises that.
    const lastDraft = [...turns].reverse().find((t) => t.draft)?.draft;
    const hasContent = current.body_html.trim() || current.subject.trim();
    const edited = hasContent && (!lastDraft || asJson(lastDraft) !== asJson(current));
    const content = edited ? `Here is the current version of the template:\n${asJson(current)}\n\n${request}` : request;

    setTurns((ts) => [...ts, { role: "user", text: request }]);
    setInput("");
    setBusy(true);
    try {
      const draft = await emailApi.generateTemplate([...history, { role: "user", content }], {
        industry: industry || null,
        goal: goal || null,
      });
      onDraft(draft);
      setTurns((ts) => [...ts, { role: "assistant", text: draft.reply, draft }]);
    } catch (err) {
      setTurns((ts) => [...ts, { role: "assistant", text: getErrorMessage(err, "The assistant couldn't write that"), error: true }]);
    } finally {
      setBusy(false);
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send(input);
    }
  };

  return (
    <Card className="flex h-[calc(100dvh-11rem)] min-h-[520px] flex-col overflow-hidden">
      <div className="flex items-center gap-3 border-b px-4 py-3">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Sparkles className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold">AI template assistant</p>
          <p className="truncate text-xs text-muted-foreground">Describe the email. Then ask for changes.</p>
        </div>
      </div>

      {presets && (
        <div className="grid grid-cols-2 gap-2 border-b px-4 py-2.5">
          <Select value={industry} onChange={(e) => setIndustry(e.target.value)} aria-label="Industry" className="h-8 text-xs">
            <option value="">Any industry</option>
            {presets.industries.map((p) => (
              <option key={p.key} value={p.key}>
                {p.label}
              </option>
            ))}
          </Select>
          <Select value={goal} onChange={(e) => setGoal(e.target.value)} aria-label="Email goal" className="h-8 text-xs">
            <option value="">Any goal</option>
            {presets.goals.map((p) => (
              <option key={p.key} value={p.key}>
                {p.label}
              </option>
            ))}
          </Select>
        </div>
      )}

      <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-4">
        {turns.length === 0 && (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Tell me what the email is for: the offer, the audience, the tone, any link or code. I'll write the subject
              and the full email.
            </p>
            <div className="space-y-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  disabled={busy || !!disabledReason}
                  onClick={() => send(s)}
                  className="w-full rounded-lg border bg-muted/30 px-3 py-2 text-left text-sm transition-colors hover:border-primary/40 hover:bg-primary/5 disabled:opacity-50"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {turns.map((t, i) =>
          t.role === "user" ? (
            <div key={i} className="flex justify-end">
              <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-primary px-3 py-2 text-sm text-primary-foreground">
                {t.text}
              </p>
            </div>
          ) : (
            <div key={i} className="flex gap-2">
              <Bot className={cn("mt-1 h-4 w-4 shrink-0", t.error ? "text-destructive" : "text-primary")} />
              <div
                className={cn(
                  "max-w-[85%] rounded-2xl rounded-tl-sm border px-3 py-2 text-sm",
                  t.error ? "border-destructive/30 bg-destructive/5 text-destructive" : "bg-muted/40"
                )}
              >
                <p className="whitespace-pre-wrap">{t.text}</p>
                {t.draft && (
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    Applied to the editor: <span className="font-medium text-foreground">{t.draft.subject}</span>
                  </p>
                )}
              </div>
            </div>
          )
        )}

        {busy && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin text-primary" /> Writing your email…
          </div>
        )}
      </div>

      <form
        className="border-t p-3"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        {disabledReason && <p className="mb-2 text-xs text-warning">{disabledReason}</p>}
        <div className="relative">
          <Textarea
            rows={3}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder={turns.some((t) => t.draft) ? "Ask for changes, e.g. “make it shorter and more urgent”" : "Describe the email you want…"}
            className="min-h-0 resize-none pr-12"
            disabled={!!disabledReason}
            aria-label="Message to the AI assistant"
          />
          <Button
            type="submit"
            size="icon-sm"
            className="absolute bottom-2 right-2"
            disabled={!input.trim() || busy || !!disabledReason}
            aria-label="Send"
          >
            <ArrowUp />
          </Button>
        </div>
        <p className="mt-1.5 text-[11px] text-muted-foreground">Enter to send · Shift+Enter for a new line</p>
      </form>
    </Card>
  );
}
