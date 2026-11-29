
"use client";

import { useState } from "react";
import InventoryTable from "./InventoryTable";
import ApprovalQueue from "./ApprovalQueue";
import ExecutionHistory from "./ExecutionHistory";
import AIChat from "./AIChat";

type InventoryItem = {
  sku: string;
  product_name: string;
  online_quantity: number;
  erp_quantity: number;
  difference: number;
  status: string;
};

type Props = {
  inventory: InventoryItem[];
};

export default function InventoryWorkspace({ inventory }: Props) {
  const [aiQuestion, setAiQuestion] = useState("");

  return (
    <>
      <InventoryTable
        inventory={inventory}
        onAskAI={(item) =>
          setAiQuestion(
            `Why is ${item.sku} (${item.product_name}) showing an inventory ${item.status}? Online quantity is ${item.online_quantity} and ERP quantity is ${item.erp_quantity}. The difference is ${item.difference}. Explain how to investigate this safely using the operational runbooks.`
          )
        }
      />

      <ApprovalQueue />

      <ExecutionHistory />

      <AIChat
        initialQuestion={aiQuestion}
        onQuestionUsed={() => setAiQuestion("")}
      />
    </>
  );
}
