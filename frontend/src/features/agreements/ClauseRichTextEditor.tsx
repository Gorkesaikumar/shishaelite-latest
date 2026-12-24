import { useEffect, useRef } from "react";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Braces,
  Heading3,
  Highlighter,
  Italic,
  List,
  ListOrdered,
  Quote,
  Table2,
  Underline,
} from "lucide-react";
import type { PlaceholderItem } from "./agreementsApi";

interface Props {
  value: string;
  onChange: (html: string) => void;
  placeholders: PlaceholderItem[];
  disabled?: boolean;
}

export function ClauseRichTextEditor({ value, onChange, placeholders, disabled }: Props) {
  const editorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (editorRef.current && editorRef.current.innerHTML !== (value || "")) {
      editorRef.current.innerHTML = value || "";
    }
  }, [value]);

  const exec = (cmd: string, val?: string) => {
    if (disabled) return;
    editorRef.current?.focus();
    document.execCommand(cmd, false, val);
    onChange(editorRef.current?.innerHTML || "");
  };

  const insertHtml = (html: string) => {
    if (disabled) return;
    editorRef.current?.focus();
    document.execCommand("insertHTML", false, html);
    onChange(editorRef.current?.innerHTML || "");
  };

  const insertTable = () => {
    insertHtml(
      `<table><thead><tr><th>Item</th><th>Details</th><th>Timeline</th></tr></thead>` +
        `<tbody><tr><td>Deliverable 1</td><td>Specify details</td><td>As agreed</td></tr></tbody></table><p></p>`
    );
  };

  const btnClass =
    "flex h-7 w-7 cursor-pointer items-center justify-center rounded-sm text-slate-600 transition-colors hover:bg-slate-200 hover:text-[#102A43] disabled:cursor-not-allowed disabled:opacity-40";

  return (
    <div className="overflow-hidden rounded-sm border border-[#D9E2EC] bg-white">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-1 border-b border-[#D9E2EC] bg-[#F4F7FA] px-2 py-1.5">
        <button type="button" className={btnClass} disabled={disabled} title="Bold" aria-label="Bold" onClick={() => exec("bold")}>
          <Bold className="h-3.5 w-3.5" />
        </button>
        <button type="button" className={btnClass} disabled={disabled} title="Italic" aria-label="Italic" onClick={() => exec("italic")}>
          <Italic className="h-3.5 w-3.5" />
        </button>
        <button type="button" className={btnClass} disabled={disabled} title="Underline" aria-label="Underline" onClick={() => exec("underline")}>
          <Underline className="h-3.5 w-3.5" />
        </button>

        <span className="mx-1 h-4 w-px bg-slate-300" />

        <button type="button" className={btnClass} disabled={disabled} title="Subheading" aria-label="Subheading" onClick={() => exec("formatBlock", "H3")}>
          <Heading3 className="h-3.5 w-3.5" />
        </button>
        <button type="button" className={btnClass} disabled={disabled} title="Bullet List" aria-label="Bullet List" onClick={() => exec("insertUnorderedList")}>
          <List className="h-3.5 w-3.5" />
        </button>
        <button type="button" className={btnClass} disabled={disabled} title="Numbered List" aria-label="Numbered List" onClick={() => exec("insertOrderedList")}>
          <ListOrdered className="h-3.5 w-3.5" />
        </button>
        <button type="button" className={btnClass} disabled={disabled} title="Callout Block" aria-label="Callout Block" onClick={() => exec("formatBlock", "BLOCKQUOTE")}>
          <Quote className="h-3.5 w-3.5" />
        </button>
        <button type="button" className={btnClass} disabled={disabled} title="Highlight Text" aria-label="Highlight Text" onClick={() => exec("hiliteColor", "#FEF3C7")}>
          <Highlighter className="h-3.5 w-3.5" />
        </button>
        <button type="button" className={btnClass} disabled={disabled} title="Insert Table" aria-label="Insert Table" onClick={insertTable}>
          <Table2 className="h-3.5 w-3.5" />
        </button>

        <span className="mx-1 h-4 w-px bg-slate-300" />

        <button type="button" className={btnClass} disabled={disabled} title="Align Left" aria-label="Align Left" onClick={() => exec("justifyLeft")}>
          <AlignLeft className="h-3.5 w-3.5" />
        </button>
        <button type="button" className={btnClass} disabled={disabled} title="Align Center" aria-label="Align Center" onClick={() => exec("justifyCenter")}>
          <AlignCenter className="h-3.5 w-3.5" />
        </button>
        <button type="button" className={btnClass} disabled={disabled} title="Align Right" aria-label="Align Right" onClick={() => exec("justifyRight")}>
          <AlignRight className="h-3.5 w-3.5" />
        </button>
        <button type="button" className={btnClass} disabled={disabled} title="Justify" aria-label="Justify" onClick={() => exec("justifyFull")}>
          <AlignJustify className="h-3.5 w-3.5" />
        </button>

        <span className="mx-1 h-4 w-px bg-slate-300" />

        {/* Dynamic Variable Dropdown */}
        <div className="flex items-center gap-1">
          <Braces className="h-3.5 w-3.5 text-[#334E68]" />
          <select
            disabled={disabled}
            defaultValue=""
            aria-label="Insert dynamic variable"
            onChange={(e) => {
              const key = e.target.value;
              if (key) {
                insertHtml(`{{${key}}}`);
                e.target.value = "";
              }
            }}
            className="h-7 cursor-pointer rounded-sm border border-[#D9E2EC] bg-white px-2 text-[11px] font-medium text-[#102A43] focus:border-[#102A43] focus:outline-none disabled:opacity-50"
          >
            <option value="">Insert Variable...</option>
            {placeholders.map((p) => (
              <option key={p.key} value={p.key}>
                {p.group}: {p.label} ({`{{${p.key}}}`})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Editable Content */}
      <div
        ref={editorRef}
        contentEditable={!disabled}
        suppressContentEditableWarning
        onInput={(e) => onChange((e.target as HTMLDivElement).innerHTML)}
        className="prose prose-sm max-w-none min-h-[120px] px-3.5 py-2.5 text-[13px] leading-relaxed text-[#243B53] focus:outline-none [&_blockquote]:border-l-2 [&_blockquote]:border-[#D6A84F] [&_blockquote]:bg-[#FCF9F0] [&_blockquote]:px-3 [&_blockquote]:py-1.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-slate-300 [&_td]:px-2 [&_td]:py-1 [&_th]:border [&_th]:border-[#102A43] [&_th]:bg-[#102A43] [&_th]:px-2 [&_th]:py-1 [&_th]:text-white [&_ul]:list-disc [&_ul]:pl-5"
      />
    </div>
  );
}
