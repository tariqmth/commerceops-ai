
"use client";

import { useMemo, useState } from "react";
import InvestigationNotes from "./InvestigationNotes";
import PhysicalCountForm from "./PhysicalCountForm";

type InventoryDiscrepancy = {
  sku: string;
  product_name: string;
  online_quantity: number;
  erp_quantity: number;
  difference: number;
  status: string;
};

type Props = {
  inventory: InventoryDiscrepancy[];
  onAskAI: (item: InventoryDiscrepancy) => void;
};

export default function InventoryTable({ inventory,onAskAI }: Props) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy, setSortBy] = useState("sku");
  const [selectedItem, setSelectedItem] = useState<InventoryDiscrepancy | null>(null);
  const investigationSteps = [
    "Check the latest stock movements in both systems.",
    "Review recent orders, returns and cancellations.",
    "Check integration logs for failed or delayed synchronization.",
    "Verify the actual physical stock count.",
    "Compare the physical count with both system quantities.",
    ];
  const filteredInventory = useMemo(() => {
    let results = inventory.filter((item) => {
      const searchText = search.toLowerCase();

      const matchesSearch =
        item.sku.toLowerCase().includes(searchText) ||
        item.product_name.toLowerCase().includes(searchText);

      const matchesStatus =
        statusFilter === "all" ||
        item.status.toLowerCase() === statusFilter;

      return matchesSearch && matchesStatus;
    });

    results = [...results].sort((a, b) => {
      switch (sortBy) {
        case "difference":
          return Math.abs(b.difference) - Math.abs(a.difference);

        case "product":
          return a.product_name.localeCompare(b.product_name);

        case "sku":
        default:
          return a.sku.localeCompare(b.sku);
      }
    });

    return results;
  }, [inventory, search, statusFilter, sortBy]);

  return (
    <section className="mb-8 overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="border-b border-slate-200 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold">
              Inventory Overview
            </h3>

            <p className="mt-1 text-xs text-slate-500">
              Online Store compared with ERP · Live API data
            </p>
          </div>

          <span className="rounded-lg bg-green-50 px-3 py-2 text-xs font-medium text-green-700">
            Live data
          </span>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-3">
          <input
            type="text"
            placeholder="Search SKU or product..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
          />

          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
          >
            <option value="all">All statuses</option>
            <option value="discrepancy">Discrepancy</option>
            <option value="matched">Matched</option>
          </select>

          <select
            value={sortBy}
            onChange={(event) => setSortBy(event.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
          >
            <option value="sku">Sort by SKU</option>
            <option value="product">Sort by product</option>
            <option value="difference">Largest difference first</option>
          </select>
        </div>

        <p className="mt-3 text-xs text-slate-500">
          Showing {filteredInventory.length} of {inventory.length} inventory records
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-5 py-4">SKU</th>
              <th className="px-5 py-4">Product</th>
              <th className="px-5 py-4">Online</th>
              <th className="px-5 py-4">ERP</th>
              <th className="px-5 py-4">Difference</th>
              <th className="px-5 py-4">Status</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100">
            {filteredInventory.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-5 py-8 text-center text-slate-500"
                >
                  No matching inventory records found.
                </td>
              </tr>
            ) : (
              filteredInventory.map((item) => (
                <tr
                    key={item.sku}
                    onClick={() => setSelectedItem(item)}
                    className="cursor-pointer hover:bg-blue-50"
                    >
                  <td className="whitespace-nowrap px-5 py-4 font-medium">
                    {item.sku}
                  </td>

                  <td className="whitespace-nowrap px-5 py-4">
                    {item.product_name}
                  </td>

                  <td className="px-5 py-4">
                    {item.online_quantity}
                  </td>

                  <td className="px-5 py-4">
                    {item.erp_quantity}
                  </td>

                  <td
                    className={`px-5 py-4 font-semibold ${
                      item.difference > 0
                        ? "text-amber-600"
                        : item.difference < 0
                          ? "text-red-600"
                          : "text-green-600"
                    }`}
                  >
                    {item.difference > 0
                      ? `+${item.difference}`
                      : item.difference}
                  </td>

                  <td className="px-5 py-4">
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-medium ${
                        item.status.toLowerCase() === "matched"
                          ? "bg-green-50 text-green-700"
                          : "bg-amber-50 text-amber-700"
                      }`}
                    >
                      {item.status.replaceAll("_", " ")}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
     
      </div>

     
      {selectedItem && (
        <div className="border-t border-slate-200 bg-slate-50 p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-semibold">
                Inventory details
              </h3>
              <p className="mt-1 text-sm text-slate-500">
                {selectedItem.sku} · {selectedItem.product_name}
              </p>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => onAskAI(selectedItem)}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
              >
                Ask AI about this SKU
              </button>

              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm hover:bg-slate-100"
              >
                Close
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <p className="text-sm text-slate-500">
                Online Store quantity
              </p>
              <p className="mt-2 text-2xl font-bold">
                {selectedItem.online_quantity}
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <p className="text-sm text-slate-500">
                ERP quantity
              </p>
              <p className="mt-2 text-2xl font-bold">
                {selectedItem.erp_quantity}
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <p className="text-sm text-slate-500">
                Quantity difference
              </p>
              <p className="mt-2 text-2xl font-bold">
                {selectedItem.difference > 0
                  ? `+${selectedItem.difference}`
                  : selectedItem.difference}
              </p>
            </div>
          </div>

          <div className="mt-4 rounded-lg border border-slate-200 bg-white p-4">
            <p className="text-sm text-slate-500">
              Inventory status
            </p>
            <p className="mt-2 font-semibold">
              {selectedItem.status.replaceAll("_", " ")}
            </p>
          </div>

          {selectedItem.status.toLowerCase() === "discrepancy" ? (
            <div className="mt-4 rounded-lg border border-amber-200 bg-white p-5">
              <h4 className="font-semibold text-amber-700">
                Recommended investigation
              </h4>

              <p className="mt-2 text-sm text-slate-600">
                The Online Store and ERP quantities do not match.
                Investigate the source of the difference before making
                any inventory changes.
              </p>

              <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm text-slate-700">
                {investigationSteps.map((step, index) => (
                  <li key={index}>{step}</li>
                ))}
              </ol>
              <PhysicalCountForm
                sku={selectedItem.sku}
                productName={selectedItem.product_name}
                onlineQuantity={selectedItem.online_quantity}
                erpQuantity={selectedItem.erp_quantity}
              />
              <InvestigationNotes sku={selectedItem.sku} />
              
              <div className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
                <strong>Safety requirement:</strong> Do not assume
                either system is correct. Inventory adjustments must
                be supported by a verified physical count and
                completed through the human approval workflow.
              </div>
            </div>
          ) : (
            <div className="mt-4 rounded-lg border border-green-200 bg-green-50 p-5">
              <h4 className="font-semibold text-green-700">
                Inventory matched
              </h4>

              <p className="mt-2 text-sm text-green-800">
                Online Store and ERP quantities currently agree.
                No inventory discrepancy investigation is required.
              </p>
            </div>
          )}

          <p className="mt-4 text-xs text-slate-500">
            Read-only inventory information from the live comparison API.
            No inventory updates have been performed.
          </p>
        </div>
      )}

    </section>
  );
}
