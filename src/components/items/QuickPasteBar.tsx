"use client";

import React, { useState } from "react";
import { Plus, Link as LinkIcon, Sparkle } from "@phosphor-icons/react";

interface QuickPasteBarProps {
  onPasteLink: (url: string) => void;
  onOpenManualAdd: () => void;
}

export function QuickPasteBar({
  onPasteLink,
  onOpenManualAdd,
}: QuickPasteBarProps) {
  const [quickInput, setQuickInput] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (quickInput.trim()) {
      onPasteLink(quickInput.trim());
      setQuickInput("");
    }
  };

  return (
    <div className="px-4 py-2 max-w-md mx-auto w-full">
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 p-1.5 pl-3 rounded-full bg-white dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 shadow-xs focus-within:ring-2 focus-within:ring-rose-500/30 transition-all"
      >
        <LinkIcon size={16} className="text-zinc-400 shrink-0" />
        <input
          type="url"
          value={quickInput}
          onChange={(e) => setQuickInput(e.target.value)}
          placeholder="Paste any product link to track..."
          className="flex-1 bg-transparent text-xs text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:outline-none min-w-0"
        />

        {quickInput.trim() ? (
          <button
            type="submit"
            className="px-3 py-1.5 rounded-full bg-rose-500 hover:bg-rose-600 text-white text-xs font-semibold shrink-0 active:scale-95 transition-all flex items-center gap-1 shadow-xs"
          >
            <Sparkle size={13} weight="fill" />
            <span>Fetch</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenManualAdd}
            className="p-1.5 rounded-full text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 shrink-0 active:scale-95 transition-all"
            title="Open Add Sheet"
          >
            <Plus size={16} weight="bold" />
          </button>
        )}
      </form>
    </div>
  );
}
