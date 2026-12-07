import { useState } from "react";
import { ImageOff } from "lucide-react";

/** Renders a template body as a WhatsApp chat bubble. {{1}} shows as the sample name. */
export default function WhatsAppPreview({
  body,
  headerImageUrl,
  sampleName = "Alex",
  compact = false,
}: {
  body: string;
  headerImageUrl?: string | null;
  sampleName?: string;
  compact?: boolean;
}) {
  const [imgError, setImgError] = useState<string | null>(null);
  const text = (body || "").replace(/\{\{\s*1\s*\}\}/g, sampleName);
  const showImage = !!headerImageUrl;

  return (
    <div className={`wa-chat-bg rounded-lg ${compact ? "p-3" : "p-4"}`}>
      <div className="max-w-[92%] rounded-lg rounded-tl-none bg-white p-1 text-[13px] leading-snug text-zinc-900 shadow-sm dark:bg-[#202c33] dark:text-zinc-100">
        {showImage &&
          (imgError === headerImageUrl ? (
            <div className="mb-1 flex aspect-[1.91/1] items-center justify-center rounded-md bg-zinc-100 text-zinc-400 dark:bg-zinc-800">
              <ImageOff className="h-5 w-5" />
            </div>
          ) : (
            <img
              src={headerImageUrl!}
              alt=""
              className="mb-1 aspect-[1.91/1] w-full rounded-md object-cover"
              onError={() => setImgError(headerImageUrl!)}
            />
          ))}
        <p className={`whitespace-pre-wrap break-words px-1.5 pt-1 ${compact ? "line-clamp-4" : ""}`}>
          {text || <span className="text-zinc-400">Message body…</span>}
        </p>
        <p className="px-1.5 pb-0.5 text-right text-[10px] text-zinc-500 dark:text-zinc-400">12:00</p>
      </div>
    </div>
  );
}
