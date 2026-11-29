
"use client";

import { useCallback, useEffect, useState } from "react";

type AuditEvent = {
  timestamp: string;
  request_id: string;
  event_type: string;
  service: string;
  details: Record<string, unknown>;
};

type AuditResponse = {
  count: number;
  events: AuditEvent[];
  error?: string;
};

type EventStatus = "successful" | "failed" | "other";

function describeEvent(event: AuditEvent): string {
  const descriptions: Record<string, string> = {
    ai_request_started: "AI request started",
    runbook_retrieval_completed: "Runbook retrieval completed",
    tool_execution_started: "Inventory tool execution started",
    tool_execution_succeeded: "Inventory tool executed successfully",
    ai_response_completed: "AI response completed",
    ai_request_failed: "AI request failed",
  };

  return (
    descriptions[event.event_type] ||
    event.event_type.replaceAll("_", " ")
  );
}

function formatTimestamp(timestamp: string): string {
  const date = new Date(timestamp);

  if (Number.isNaN(date.getTime())) {
    return timestamp;
  }

  return date.toLocaleString();
}

function getEventStatus(eventType: string): EventStatus {
  const type = eventType.toLowerCase();

  if (type.includes("failed") || type.includes("error")) {
    return "failed";
  }

  if (type.includes("succeeded") || type.includes("completed")) {
    return "successful";
  }

  return "other";
}

function StatusBadge({ status }: { status: EventStatus }) {
  const styles: Record<EventStatus, string> = {
    successful: "bg-green-50 text-green-700",
    failed: "bg-red-50 text-red-700",
    other: "bg-slate-100 text-slate-600",
  };

  return (
    <span
      className={`rounded-full px-2 py-1 text-xs font-medium ${styles[status]}`}
    >
      {status}
    </span>
  );
}

export default function RecentActivity() {
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [requestSearch, setRequestSearch] = useState("");
  const [eventTypeFilter, setEventTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const [expandedEvent, setExpandedEvent] = useState<string | null>(null);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch(
        "/api/audit/events?limit=100",
        { cache: "no-store" }
      );

      if (!response.ok) {
        throw new Error("Unable to load audit events");
      }

      const data: AuditResponse = await response.json();

      setEvents(data.events || []);

      if (data.error) {
        setError(data.error);
      }
    } catch {
      setError("Audit activity is temporarily unavailable.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  const eventTypes = Array.from(
    new Set(events.map((event) => event.event_type))
  );

  const filteredEvents = events.filter((event) => {
    const matchesRequest =
      event.request_id
        .toLowerCase()
        .includes(requestSearch.toLowerCase().trim());

    const matchesType =
      eventTypeFilter === "all" ||
      event.event_type === eventTypeFilter;

    const status = getEventStatus(event.event_type);

    const matchesStatus =
      statusFilter === "all" ||
      status === statusFilter;

    return matchesRequest && matchesType && matchesStatus;
  });

  const failedCount = events.filter(
    (event) => getEventStatus(event.event_type) === "failed"
  ).length;

  const successfulCount = events.filter(
    (event) => getEventStatus(event.event_type) === "successful"
  ).length;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold">Recent activity</h3>

          <p className="mt-1 text-xs text-slate-500">
            Live audit events and operational history
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadEvents()}
          disabled={loading}
          className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {/* Summary */}
      <div className="mt-5 grid grid-cols-3 gap-3">
        <div className="rounded-lg bg-slate-50 p-3">
          <p className="text-xs text-slate-500">Total events</p>
          <p className="mt-1 text-xl font-bold">{events.length}</p>
        </div>

        <div className="rounded-lg bg-green-50 p-3">
          <p className="text-xs text-green-700">Successful</p>
          <p className="mt-1 text-xl font-bold text-green-700">
            {successfulCount}
          </p>
        </div>

        <div className="rounded-lg bg-red-50 p-3">
          <p className="text-xs text-red-700">Failed</p>
          <p className="mt-1 text-xl font-bold text-red-700">
            {failedCount}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <input
          type="text"
          value={requestSearch}
          onChange={(event) => setRequestSearch(event.target.value)}
          placeholder="Search request ID..."
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
        />

        <select
          value={eventTypeFilter}
          onChange={(event) => setEventTypeFilter(event.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
        >
          <option value="all">All event types</option>

          {eventTypes.map((type) => (
            <option key={type} value={type}>
              {type.replaceAll("_", " ")}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
        >
          <option value="all">All statuses</option>
          <option value="successful">Successful</option>
          <option value="failed">Failed</option>
          <option value="other">Other</option>
        </select>
      </div>

      {/* Results */}
      <div className="mt-3 flex items-center justify-between">
        <p className="text-xs text-slate-500">
          Showing {filteredEvents.length} of {events.length} events
        </p>
      </div>

      {error && (
        <div className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-600">
          {error}
        </div>
      )}

      {loading && events.length === 0 ? (
        <div className="mt-5 rounded-lg bg-slate-50 p-5 text-center text-sm text-slate-500">
          Loading audit activity...
        </div>
      ) : filteredEvents.length === 0 ? (
        <div className="mt-5 rounded-lg bg-slate-50 p-5 text-center text-sm text-slate-500">
          No matching audit events found.
        </div>
      ) : (
        <div className="mt-5 max-h-96 space-y-3 overflow-y-auto">
          {filteredEvents.map((event, index) => {
            const status = getEventStatus(event.event_type);
            const eventKey = `${event.timestamp}-${index}`;
            const expanded = expandedEvent === eventKey;

            return (
              <div
                key={eventKey}
                className="rounded-lg border border-slate-100 p-3"
              >
                <div className="flex items-start gap-3">
                  <span
                    className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${
                      status === "failed"
                        ? "bg-red-500"
                        : status === "successful"
                          ? "bg-green-500"
                          : "bg-slate-400"
                    }`}
                  />

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium text-slate-800">
                        {describeEvent(event)}
                      </p>

                      <StatusBadge status={status} />
                    </div>

                    <p className="mt-1 text-xs text-slate-500">
                      {formatTimestamp(event.timestamp)}
                    </p>

                    <p className="mt-1 break-all text-xs text-slate-400">
                      Request ID: {event.request_id}
                    </p>

                    {event.event_type === "tool_execution_succeeded" && (
                      <p className="mt-1 text-xs text-green-700">
                        {String(event.details.discrepancy_count ?? 0)}
                        {" "}discrepancies found
                      </p>
                    )}

                    {status === "failed" && (
                      <p className="mt-1 text-xs text-red-600">
                        Error: {String(event.details.error_type ?? "Unknown error")}
                      </p>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedEvent(expanded ? null : eventKey)
                      }
                      className="mt-2 text-xs font-medium text-blue-600 hover:text-blue-800"
                    >
                      {expanded ? "Hide details" : "View details"}
                    </button>

                    {expanded && (
                      <pre className="mt-3 overflow-x-auto rounded-lg bg-slate-950 p-3 text-xs text-green-300">
                        {JSON.stringify(event, null, 2)}
                      </pre>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
