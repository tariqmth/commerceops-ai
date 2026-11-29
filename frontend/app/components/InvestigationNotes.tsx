
"use client";

import { useEffect, useState } from "react";

type InvestigationNote = {
  timestamp: string;
  request_id: string;
  sku: string;
  product_name?: string | null;
  note: string;
  created_by: string;
};

type Props = {
  sku: string;
};

export default function InvestigationNotes({ sku }: Props) {
  const [notes, setNotes] = useState<InvestigationNote[]>([]);
  const [noteText, setNoteText] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function loadNotes() {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `/api/inventory/${encodeURIComponent(sku)}/investigation-notes`,
        { cache: "no-store" }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail || data.error || "Could not load investigation notes."
        );
      }

      setNotes(data.notes || []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not load investigation notes."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setNotes([]);
    setNoteText("");
    loadNotes();
  }, [sku]);

  async function saveNote() {
    if (!noteText.trim()) {
      setError("Please enter an investigation note.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const response = await fetch(
        `/api/inventory/${encodeURIComponent(sku)}/investigation-notes`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            note: noteText.trim(),
            created_by: "operations_user",
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail || data.error || "Could not save investigation note."
        );
      }

      setNoteText("");
      await loadNotes();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not save investigation note."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="mt-6 border-t border-gray-200 pt-6">
      <h3 className="text-lg font-semibold text-gray-900">
        Investigation Notes
      </h3>

      <p className="mt-1 text-sm text-gray-500">
        Record investigation findings for {sku}. Notes do not change inventory.
      </p>

      <textarea
        value={noteText}
        onChange={(event) => setNoteText(event.target.value)}
        maxLength={2000}
        rows={4}
        placeholder="Enter investigation findings..."
        className="mt-4 w-full rounded-lg border border-gray-300 p-3 text-sm text-gray-900 focus:border-blue-500 focus:outline-none"
      />

      <div className="mt-2 flex items-center justify-between">
        <span className="text-xs text-gray-500">
          {noteText.length}/2000 characters
        </span>

        <button
          onClick={saveNote}
          disabled={saving || !noteText.trim()}
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? "Saving..." : "Save Investigation Note"}
        </button>
      </div>

      {error && (
        <p className="mt-3 text-sm text-red-600">{error}</p>
      )}

      <div className="mt-6">
        <h4 className="font-medium text-gray-900">
          Previous Notes ({notes.length})
        </h4>

        {loading ? (
          <p className="mt-3 text-sm text-gray-500">Loading notes...</p>
        ) : notes.length === 0 ? (
          <p className="mt-3 text-sm text-gray-500">
            No investigation notes recorded for this SKU.
          </p>
        ) : (
          <div className="mt-3 space-y-3">
            {notes.map((item, index) => (
              <article
                key={`${item.timestamp}-${index}`}
                className="rounded-lg border border-gray-200 bg-gray-50 p-4"
              >
                <p className="whitespace-pre-wrap text-sm text-gray-800">
                  {item.note}
                </p>

                <div className="mt-3 flex flex-wrap justify-between gap-2 text-xs text-gray-500">
                  <span>By: {item.created_by}</span>
                  <span>
                    {new Date(item.timestamp).toLocaleString()}
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
