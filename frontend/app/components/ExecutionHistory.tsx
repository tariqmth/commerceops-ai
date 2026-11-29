
"use client";

import { useEffect, useState } from "react";

type ObservedQuantities = {
  online_store?: number;
  erp?: number;
};

type ExecutionRecord = {
  approval_id: string;
  sku: string;
  target_quantity: number;
  status: string;
  verification_passed: boolean;
  created_at?: string;
  completed_at?: string | null;
  updated_services?: string[];
  observed_quantities?: ObservedQuantities | null;
  recovery_attempts?: number;
  failure_message?: string | null;
  events?: unknown[];
};

type ExecutionResponse = {
  count: number;
  executions: ExecutionRecord[];
  error?: string;
};

type Filter = "all" | "completed" | "attention";

function formatDate(value?: string | null): string {
  if (!value) return "Not available";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleString();
}

function getStatusClasses(status: string): string {
  switch (status.toLowerCase()) {
    case "completed":
    case "reconciled":
    case "recovered":
      return "bg-green-100 text-green-800";

    case "in_progress":
      return "bg-blue-100 text-blue-800";

    default:
      return "bg-red-100 text-red-800";
  }
}

function isCompleted(status: string): boolean {
  return ["completed", "reconciled", "recovered"].includes(
    status.toLowerCase()
  );
}

export default function ExecutionHistory() {
  const [executions, setExecutions] = useState<ExecutionRecord[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadExecutions() {
    try {
      setLoading(true);
      setError("");

      const response = await fetch("/api/executions", {
        cache: "no-store",
      });

      const data: ExecutionResponse = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to load execution history");
      }

      setExecutions(data.executions || []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "An unexpected error occurred"
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadExecutions();
  }, []);

  const filteredExecutions = executions.filter((execution) => {
    if (filter === "completed") {
      return isCompleted(execution.status);
    }

    if (filter === "attention") {
      return !isCompleted(execution.status);
    }

    return true;
  });

  const completedCount = executions.filter((execution) =>
    isCompleted(execution.status)
  ).length;

  const attentionCount = executions.length - completedCount;

  return (
    <section className="mt-8 rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-gray-900">
            Inventory Execution History
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            Historical inventory changes reconstructed from the audit log.
          </p>
        </div>

        <button
          type="button"
          onClick={loadExecutions}
          disabled={loading}
          className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-lg bg-gray-50 p-4">
          <p className="text-sm text-gray-500">Total executions</p>
          <p className="mt-1 text-2xl font-semibold text-gray-900">
            {executions.length}
          </p>
        </div>

        <div className="rounded-lg bg-green-50 p-4">
          <p className="text-sm text-green-700">Completed successfully</p>
          <p className="mt-1 text-2xl font-semibold text-green-800">
            {completedCount}
          </p>
        </div>

        <div className="rounded-lg bg-red-50 p-4">
          <p className="text-sm text-red-700">Needs attention</p>
          <p className="mt-1 text-2xl font-semibold text-red-800">
            {attentionCount}
          </p>
        </div>
      </div>

      <div className="mb-5 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setFilter("all")}
          className={`rounded-lg px-3 py-2 text-sm font-medium ${
            filter === "all"
              ? "bg-gray-900 text-white"
              : "bg-gray-100 text-gray-700 hover:bg-gray-200"
          }`}
        >
          All ({executions.length})
        </button>

        <button
          type="button"
          onClick={() => setFilter("completed")}
          className={`rounded-lg px-3 py-2 text-sm font-medium ${
            filter === "completed"
              ? "bg-green-700 text-white"
              : "bg-gray-100 text-gray-700 hover:bg-gray-200"
          }`}
        >
          Completed ({completedCount})
        </button>

        <button
          type="button"
          onClick={() => setFilter("attention")}
          className={`rounded-lg px-3 py-2 text-sm font-medium ${
            filter === "attention"
              ? "bg-red-700 text-white"
              : "bg-gray-100 text-gray-700 hover:bg-gray-200"
          }`}
        >
          Needs attention ({attentionCount})
        </button>
      </div>

      {loading && (
        <p className="py-6 text-center text-sm text-gray-500">
          Loading execution history...
        </p>
      )}

      {!loading && error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {!loading && !error && filteredExecutions.length === 0 && (
        <p className="rounded-lg bg-gray-50 py-8 text-center text-sm text-gray-500">
          No execution records found.
        </p>
      )}

      {!loading && !error && filteredExecutions.length > 0 && (
        <div className="space-y-4">
          {filteredExecutions.map((execution) => (
            <article
              key={execution.approval_id}
              className="rounded-lg border border-gray-200 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-semibold text-gray-900">
                    {execution.sku}
                  </h3>
                  <p className="text-xs text-gray-500">
                    Approval ID: {execution.approval_id}
                  </p>
                </div>

                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${getStatusClasses(
                    execution.status
                  )}`}
                >
                  {execution.status.replaceAll("_", " ")}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <p className="text-xs text-gray-500">Target quantity</p>
                  <p className="mt-1 font-semibold text-gray-900">
                    {execution.target_quantity}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-gray-500">
                    Online store quantity
                  </p>
                  <p className="mt-1 font-semibold text-gray-900">
                    {execution.observed_quantities?.online_store ?? "N/A"}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-gray-500">ERP quantity</p>
                  <p className="mt-1 font-semibold text-gray-900">
                    {execution.observed_quantities?.erp ?? "N/A"}
                  </p>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs text-gray-500">Started</p>
                  <p className="mt-1 text-sm text-gray-700">
                    {formatDate(execution.created_at)}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-gray-500">Completed</p>
                  <p className="mt-1 text-sm text-gray-700">
                    {formatDate(execution.completed_at)}
                  </p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-gray-600">
                <p>
                  Verification:{" "}
                  <span
                    className={
                      execution.verification_passed
                        ? "font-semibold text-green-700"
                        : "font-semibold text-red-700"
                    }
                  >
                    {execution.verification_passed
                      ? "Passed"
                      : "Not verified"}
                  </span>
                </p>

                <p>
                  Recovery attempts:{" "}
                  <span className="font-semibold">
                    {execution.recovery_attempts ?? 0}
                  </span>
                </p>

                <p>
                  Audit events:{" "}
                  <span className="font-semibold">
                    {execution.events?.length ?? 0}
                  </span>
                </p>
              </div>

              {execution.updated_services &&
                execution.updated_services.length > 0 && (
                  <div className="mt-3 text-sm text-gray-600">
                    Updated services:{" "}
                    <span className="font-medium">
                      {execution.updated_services.join(", ")}
                    </span>
                  </div>
                )}

              {execution.failure_message && (
                <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3">
                  <p className="text-xs font-semibold text-red-800">
                    Failure details
                  </p>
                  <p className="mt-1 text-sm text-red-700">
                    {execution.failure_message}
                  </p>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
