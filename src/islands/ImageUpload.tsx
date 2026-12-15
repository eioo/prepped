import { useCallback, useEffect, useState, useRef } from "react";
import { X, Image as ImageIcon, Loader2 } from "lucide-react";
import {
  fileToDataUrl,
  normalizeImageForUpload,
  uploadWithJsonFallback,
} from "@/lib/browser-image";
import { t } from "@/lib/i18n";

interface Props {
  value?: string;
  onChange: (url: string) => void;
  subdir?: "recipes" | "cook-logs";
  pasteEnabled?: boolean;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  );
}

function getPastedImageFile(event: ClipboardEvent): File | null {
  const data = event.clipboardData;
  if (!data) return null;
  if (data.types.includes("text/plain") && isEditableTarget(event.target)) return null;
  for (const item of Array.from(data.items)) {
    if (item.kind !== "file" || !item.type.startsWith("image/")) continue;
    const file = item.getAsFile();
    if (file) return file;
  }
  for (const file of Array.from(data.files)) {
    if (file.type.startsWith("image/")) return file;
  }
  return null;
}

async function readErrorMessage(response: Response) {
  try {
    const data = (await response.json()) as { error?: unknown };
    if (typeof data.error === "string" && data.error.trim()) {
      return data.error;
    }
  } catch {
    // Ignore parse issues.
  }
  return `${t("upload.failed")} (HTTP ${response.status})`;
}

export default function ImageUpload({
  value,
  onChange,
  subdir = "recipes",
  pasteEnabled = false,
}: Props) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const uploadingRef = useRef(false);

  const uploadFile = useCallback(
    async (file: File) => {
      if (uploadingRef.current) return;
      uploadingRef.current = true;
      setError("");
      setUploading(true);

      try {
        const normalizedFile = await normalizeImageForUpload(file);
        const formData = new FormData();
        formData.append("file", normalizedFile);
        formData.append("subdir", subdir);

        const res = await uploadWithJsonFallback("/api/images/upload", formData, async () => ({
          image: await fileToDataUrl(normalizedFile),
          subdir,
          mimeType: normalizedFile.type,
        }));

        if (!res.ok) {
          setError(await readErrorMessage(res));
          return;
        }

        const { full } = await res.json();
        onChange(full);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          setError(`${t("upload.failed")} (timeout)`);
        } else {
          setError(t("upload.failed"));
        }
      } finally {
        uploadingRef.current = false;
        setUploading(false);
      }
    },
    [onChange, subdir],
  );

  useEffect(() => {
    if (!pasteEnabled) return;

    function handlePaste(event: ClipboardEvent) {
      const file = getPastedImageFile(event);
      if (!file) return;
      event.preventDefault();
      void uploadFile(file);
    }

    document.addEventListener("paste", handlePaste);
    return () => document.removeEventListener("paste", handlePaste);
  }, [pasteEnabled, uploadFile]);

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) uploadFile(file);
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) uploadFile(file);
  }

  const imageUrl = value ? (value.startsWith("/") ? `/api/uploads${value}` : value) : null;

  return (
    <div className="space-y-2">
      {imageUrl ? (
        <div className="relative inline-block">
          <img
            src={imageUrl}
            alt={t("upload.preview")}
            className="rounded-[20px] max-w-xs max-h-48 object-cover"
          />
          {uploading && (
            <div className="absolute inset-0 flex items-center justify-center rounded-[20px] bg-background/70">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          )}
          <button
            type="button"
            onClick={() => onChange("")}
            aria-label={t("common.delete")}
            className="absolute top-2 right-2 inline-flex size-8 items-center justify-center rounded-full bg-background text-foreground hover:bg-secondary cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onDrop={handleDrop}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onClick={() => inputRef.current?.click()}
          className={`block w-full rounded-[20px] border-[1.5px] border-dashed p-8 text-center cursor-pointer transition-colors ${
            dragOver
              ? "border-foreground bg-secondary"
              : "border-muted-foreground/50 hover:border-foreground hover:bg-secondary"
          }`}
        >
          {uploading ? (
            <span className="flex flex-col items-center gap-2">
              <Loader2 className="h-6 w-6 animate-spin" />
              <span className="text-sm text-muted-foreground">{t("upload.uploading")}</span>
            </span>
          ) : (
            <>
              <ImageIcon className="h-6 w-6 mx-auto mb-3" />
              <span className="block text-sm font-medium">{t("upload.dropHint")}</span>
              <span className="block text-sm text-muted-foreground mt-1">
                {t("upload.fileTypes")}
              </span>
            </>
          )}
        </button>
      )}
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFileChange}
        className="hidden"
      />
      {pasteEnabled && <p className="text-xs text-muted-foreground">{t("upload.pasteHint")}</p>}
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
