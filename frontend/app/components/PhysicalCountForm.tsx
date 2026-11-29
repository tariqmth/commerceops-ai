
"use client";

import { useState } from "react";

type Props = {
  sku: string;
  productName: string;
  onlineQuantity: number;
  erpQuantity: number;
};

export default function PhysicalCountForm({
  sku,
  productName,
  onlineQuantity,
  erpQuantity,
}: Props) {
  const [physicalCount, setPhysicalCount] = useState("");
  const [countReference, setCountReference] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function submitProposal() {
    setError("");
    setSuccess("");

    const quantity = Number(physicalCount);

    if (
      physicalCount.trim() === "" ||
      !Number.isSafeInteger(quantity) ||
      quantity < 0
    ) {
      setError("Enter a valid non-negative whole number.");
      return;
    }

    if (!countReference.trim()) {
      setError("Enter a physical count reference.");
      return;
    }

    if (!reason.trim()) {
      setError("Enter a reason for the proposed adjustment.");
      return;
    }

    setSaving(true);

    try {
      const response = await fetch("/api/approvals", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action_type: "inventory_adjustment",
          description: `Inventory correction proposal for ${sku} (${productName})`,
          proposed_changes: {
            sku,
            target_quantity: quantity,
            physical_count: quantity,
            count_reference: countReference.trim(),
            reason: reason.trim(),
            expected_online_quantity: onlineQuantity,
            expected_erp_quantity: erpQuantity,
          },
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail ||
            data.error ||
            "Could not create the approval request."
        );
      }

      setSuccess(
        `Proposal created successfully. Approval ID: ${data.approval_id}`
      );

      setPhysicalCount("");
      setCountReference("");
      setReason("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not create the approval request."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-5 rounded-lg border border-blue-200 bg-white p-5">
      <h4 className="font-semibold text-blue-800">
        Propose Inventory Correction
      </h4>

      <p className="mt-2 text-sm text-slate-600">
        Record a verified physical count. This creates a proposal
        for human approval. It does not update inventory.
      </p>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Physical stock count
          </label>

          <input
            type="number"
            min="0"
            step="1"
            value={physicalCount}
            onChange={(event) => setPhysicalCount(event.target.value)}
            placeholder="Enter verified quantity"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Count reference
          </label>

          <input
            type="text"
            value={countReference}
            onChange={(event) => setCountReference(event.target.value)}
            placeholder="e.g. COUNT-2026-001"
            maxLength={100}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
      </div>

      <div className="mt-3">
        <label className="mb-1 block text-sm font-medium text-slate-700">
          Reason for adjustment
        </label>

        <textarea
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="Explain the physical count and why a correction is proposed..."
          maxLength={1000}
          rows={3}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
      </div>

      <div className="mt-3 rounded-lg bg-slate-50 p-3 text-sm">
        <p className="font-medium text-slate-700">
          Expected quantities at proposal time
        </p>

        <div className="mt-2 flex justify-between">
          <span>Online Store</span>
          <strong>{onlineQuantity}</strong>
        </div>

        <div className="mt-1 flex justify-between">
          <span>ERP</span>
          <strong>{erpQuantity}</strong>
        </div>
      </div>

      {error && (
        <p className="mt-3 text-sm text-red-600">{error}</p>
      )}

      {success && (
        <p className="mt-3 break-words text-sm text-green-700">
          {success}
        </p>
      )}

      <button
        type="button"
        onClick={submitProposal}
        disabled={saving}
        className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
      >
        {saving ? "Submitting..." : "Submit for Human Approval"}
      </button>
    </div>
  );
}
