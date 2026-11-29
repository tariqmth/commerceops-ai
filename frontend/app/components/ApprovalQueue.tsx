
"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type ProposedChanges = {
  sku: string;
  target_quantity: number;
  physical_count: number;
  count_reference: string;
  reason: string;
  expected_online_quantity: number;
  expected_erp_quantity: number;
};

type Approval = {
  approval_id: string;
  request_id: string;
  action_type: string;
  description: string;
  proposed_changes: ProposedChanges;
  status: string;
  created_at: string;
  decided_at: string | null;
  decision: {
    decided_by: string;
    role: string;
    comment: string;
  } | null;
};

type ApprovalResponse = {
  count: number;
  approvals: Approval[];
};

type ExecutionRecord = {
  approval_id: string;
  status: string;
  sku: string;
  target_quantity: number;
  updated_services: string[];
  verification_passed: boolean;
  observed_quantities: {
    online_store: number | null;
    erp: number | null;
  } | null;
  failure_message?: string | null;
  failure_type?: string | null;
  completed_at?: string | null;
  recovery_attempts?: number;
  recovered_at?: string | null;
};

export default function ApprovalQueue() {
  const router = useRouter();

  const [approvals, setApprovals] = useState<Approval[]>([]);
  const [executions, setExecutions] = useState<
    Record<string, ExecutionRecord>
  >({});

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [comments, setComments] = useState<Record<string, string>>({});

  const loadApprovals = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/approvals", {
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail || data.error || "Unable to load approvals."
        );
      }

      const result = data as ApprovalResponse;
      const approvalList = result.approvals || [];

      setApprovals(approvalList);

      // Retrieve execution records for approved inventory proposals.
      const approved = approvalList.filter(
        (approval) =>
          approval.status === "approved" &&
          approval.action_type === "inventory_adjustment"
      );

      const executionResults = await Promise.all(
        approved.map(async (approval) => {
          try {
            const executionResponse = await fetch(
              `/api/approvals/${approval.approval_id}/execution`,
              { cache: "no-store" }
            );

            // A 404 means execution has not started yet.
            if (!executionResponse.ok) {
              return null;
            }

            const execution =
              (await executionResponse.json()) as ExecutionRecord;

            return [approval.approval_id, execution] as const;
          } catch {
            return null;
          }
        })
      );

      const executionMap: Record<string, ExecutionRecord> = {};

      for (const result of executionResults) {
        if (result) {
          executionMap[result[0]] = result[1];
        }
      }

      setExecutions(executionMap);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load approvals."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadApprovals();
  }, [loadApprovals]);

  async function decideApproval(
    approvalId: string,
    decision: "approved" | "rejected"
  ) {
    setError("");
    setMessage("");

    const confirmed = window.confirm(
      `Are you sure you want to ${decision} this inventory proposal?`
    );

    if (!confirmed) return;

    setProcessingId(approvalId);

    try {
      const response = await fetch(
        `/api/approvals/${approvalId}/decision`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            decision,
            decided_by: "demo_warehouse_manager",
            role: "warehouse_manager",
            comment: comments[approvalId] || "",
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail || data.error || "Unable to record decision."
        );
      }

      setMessage(
        `Approval ${decision} successfully. No inventory was changed.`
      );

      await loadApprovals();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to record decision."
      );
    } finally {
      setProcessingId(null);
    }
  }

  async function executeApproval(approval: Approval) {
    const changes = approval.proposed_changes;

    setError("");
    setMessage("");

    const confirmed = window.confirm(
      `EXECUTE INVENTORY ADJUSTMENT?\n\n` +
      `SKU: ${changes.sku}\n` +
      `Online Store: ${changes.expected_online_quantity} → ${changes.target_quantity}\n` +
      `ERP: ${changes.expected_erp_quantity} → ${changes.target_quantity}\n\n` +
      `Both mock inventory systems will be updated and independently verified.\n\n` +
      `Continue?`
    );

    if (!confirmed) return;

    setProcessingId(approval.approval_id);

    try {
      const response = await fetch(
        `/api/approvals/${approval.approval_id}/execute`,
        {
          method: "POST",
          cache: "no-store",
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail || data.error || "Inventory execution failed."
        );
      }

      setExecutions((previous) => ({
        ...previous,
        [approval.approval_id]: data as ExecutionRecord,
      }));

      setMessage(
        `Execution finished with status: ${data.status}. ` +
        `Verification: ${data.verification_passed ? "passed" : "not passed"}.`
      );

      await loadApprovals();
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Inventory execution failed."
      );

      // Refresh execution status in case the backend recorded a partial failure.
      await loadApprovals();
    } finally {
      setProcessingId(null);
    }
  }

  async function recoverApproval(approvalId: string) {
    setError("");
    setMessage("");

    const confirmed = window.confirm(
      "Attempt safe inventory recovery?\n\n" +
      "The system will inspect both inventory services and update only " +
      "services still at their original approved quantities.\n\n" +
      "Unexpected quantities will cause recovery to stop."
    );

    if (!confirmed) return;

    setProcessingId(approvalId);

    try {
      const response = await fetch(
        `/api/approvals/${approvalId}/recover`,
        {
          method: "POST",
          cache: "no-store",
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail || data.error || "Inventory recovery failed."
        );
      }

      setExecutions((previous) => ({
        ...previous,
        [approvalId]: data as ExecutionRecord,
      }));

      setMessage(
        `Recovery finished with status: ${data.status}. ` +
        `Verification: ${data.verification_passed ? "passed" : "not passed"}.`
      );

      await loadApprovals();
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Inventory recovery failed."
      );

      await loadApprovals();
    } finally {
      setProcessingId(null);
    }
  }

  function renderExecutionStatus(execution: ExecutionRecord) {
    const quantities = execution.observed_quantities;

    return (
      <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
        <h4 className="font-semibold text-slate-900">
          Execution Details
        </h4>

        <p className="mt-2 text-sm">
          <strong>Status:</strong>{" "}
          <span className="font-semibold">
            {execution.status.toUpperCase()}
          </span>
        </p>

        <p className="mt-2 text-sm">
          <strong>Verification:</strong>{" "}
          {execution.verification_passed ? (
            <span className="font-semibold text-green-700">
              Passed
            </span>
          ) : (
            <span className="font-semibold text-amber-700">
              Not verified
            </span>
          )}
        </p>

        {quantities && (
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-lg bg-white p-3">
              <p className="text-xs text-slate-500">
                Observed Online Store quantity
              </p>
              <p className="mt-1 text-lg font-bold">
                {quantities.online_store ?? "Unavailable"}
              </p>
            </div>

            <div className="rounded-lg bg-white p-3">
              <p className="text-xs text-slate-500">
                Observed ERP quantity
              </p>
              <p className="mt-1 text-lg font-bold">
                {quantities.erp ?? "Unavailable"}
              </p>
            </div>
          </div>
        )}

        {execution.updated_services?.length > 0 && (
          <p className="mt-3 text-sm">
            <strong>Updated services:</strong>{" "}
            {execution.updated_services.join(", ")}
          </p>
        )}

        {execution.failure_message && (
          <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">
            <strong>Execution message:</strong>{" "}
            {execution.failure_message}
          </p>
        )}

        {execution.recovery_attempts !== undefined && (
          <p className="mt-2 text-sm text-slate-600">
            <strong>Recovery attempts:</strong>{" "}
            {execution.recovery_attempts}
          </p>
        )}

        {execution.status === "partial_failure" && (
          <button
            type="button"
            disabled={processingId !== null}
            onClick={() =>
              void recoverApproval(execution.approval_id)
            }
            className="mt-4 rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700 disabled:opacity-50"
          >
            {processingId === execution.approval_id
              ? "Processing..."
              : "Attempt Safe Recovery"}
          </button>
        )}
      </div>
    );
  }

  return (
    <section className="mt-8 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Manager Approval Queue
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Review inventory correction proposals before execution.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadApprovals()}
          disabled={loading || processingId !== null}
          className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          {loading ? "Loading..." : "Refresh"}
        </button>
      </div>

      {error && (
        <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {message && (
        <p className="mt-4 rounded-lg bg-green-50 p-3 text-sm text-green-700">
          {message}
        </p>
      )}

      <div className="mt-5">
        {loading ? (
          <p className="text-sm text-slate-500">
            Loading approval requests...
          </p>
        ) : approvals.length === 0 ? (
          <p className="rounded-lg bg-slate-50 p-5 text-sm text-slate-600">
            No approval requests found.
          </p>
        ) : (
          <div className="space-y-5">
            {approvals.map((approval) => {
              const changes = approval.proposed_changes;
              const pending = approval.status === "pending";
              const execution = executions[approval.approval_id];

              return (
                <article
                  key={approval.approval_id}
                  className="rounded-lg border border-slate-200 p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-semibold text-slate-900">
                        {approval.description}
                      </h3>

                      <p className="mt-1 break-all text-xs text-slate-500">
                        Approval ID: {approval.approval_id}
                      </p>

                      <p className="mt-1 text-xs text-slate-500">
                        Created:{" "}
                        {new Date(approval.created_at).toLocaleString()}
                      </p>
                    </div>

                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        approval.status === "pending"
                          ? "bg-amber-100 text-amber-800"
                          : approval.status === "approved"
                            ? "bg-green-100 text-green-800"
                            : "bg-red-100 text-red-800"
                      }`}
                    >
                      {approval.status.toUpperCase()}
                    </span>
                  </div>

                  {approval.action_type === "inventory_adjustment" && (
                    <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <div className="rounded-lg bg-slate-50 p-3">
                        <p className="text-xs text-slate-500">SKU</p>
                        <p className="mt-1 font-semibold">{changes.sku}</p>
                      </div>

                      <div className="rounded-lg bg-slate-50 p-3">
                        <p className="text-xs text-slate-500">
                          Online quantity
                        </p>
                        <p className="mt-1 font-semibold">
                          {changes.expected_online_quantity}
                        </p>
                      </div>

                      <div className="rounded-lg bg-slate-50 p-3">
                        <p className="text-xs text-slate-500">
                          ERP quantity
                        </p>
                        <p className="mt-1 font-semibold">
                          {changes.expected_erp_quantity}
                        </p>
                      </div>

                      <div className="rounded-lg bg-blue-50 p-3">
                        <p className="text-xs text-blue-700">
                          Proposed quantity
                        </p>
                        <p className="mt-1 font-semibold text-blue-900">
                          {changes.target_quantity}
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="mt-4 space-y-2 text-sm">
                    <p>
                      <strong>Physical count:</strong>{" "}
                      {changes.physical_count}
                    </p>
                    <p>
                      <strong>Count reference:</strong>{" "}
                      {changes.count_reference}
                    </p>
                    <p>
                      <strong>Reason:</strong> {changes.reason}
                    </p>
                  </div>

                  {approval.decision && (
                    <div className="mt-4 rounded-lg bg-slate-50 p-3 text-sm">
                      <p>
                        <strong>Decision by:</strong>{" "}
                        {approval.decision.decided_by}
                      </p>
                      <p>
                        <strong>Role:</strong> {approval.decision.role}
                      </p>
                      <p>
                        <strong>Comment:</strong>{" "}
                        {approval.decision.comment || "No comment"}
                      </p>
                    </div>
                  )}

                  {pending &&
                    approval.action_type === "inventory_adjustment" && (
                      <div className="mt-5 border-t border-slate-200 pt-4">
                        <label className="mb-2 block text-sm font-medium text-slate-700">
                          Manager review comment
                        </label>

                        <textarea
                          rows={2}
                          value={comments[approval.approval_id] || ""}
                          onChange={(event) =>
                            setComments((previous) => ({
                              ...previous,
                              [approval.approval_id]: event.target.value,
                            }))
                          }
                          placeholder="Add a review comment..."
                          className="w-full rounded-lg border border-slate-300 p-3 text-sm"
                        />

                        <div className="mt-3 flex flex-wrap gap-3">
                          <button
                            type="button"
                            disabled={processingId !== null}
                            onClick={() =>
                              void decideApproval(
                                approval.approval_id,
                                "approved"
                              )
                            }
                            className="rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-50"
                          >
                            {processingId === approval.approval_id
                              ? "Processing..."
                              : "Approve"}
                          </button>

                          <button
                            type="button"
                            disabled={processingId !== null}
                            onClick={() =>
                              void decideApproval(
                                approval.approval_id,
                                "rejected"
                              )
                            }
                            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    )}

                  {approval.status === "approved" &&
                    approval.action_type === "inventory_adjustment" && (
                      <div className="mt-5 border-t border-slate-200 pt-4">
                        <h4 className="font-semibold text-slate-900">
                          Inventory Execution
                        </h4>

                        {!execution ? (
                          <div className="mt-3">
                            <p className="text-sm text-slate-600">
                              Approved and awaiting controlled execution.
                              No inventory has been changed yet.
                            </p>

                            <button
                              type="button"
                              disabled={processingId !== null}
                              onClick={() =>
                                void executeApproval(approval)
                              }
                              className="mt-3 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                            >
                              {processingId === approval.approval_id
                                ? "Executing..."
                                : "Execute Approved Adjustment"}
                            </button>
                          </div>
                        ) : (
                          renderExecutionStatus(execution)
                        )}
                      </div>
                    )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
