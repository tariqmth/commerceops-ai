import RecentActivity from "./components/RecentActivity";
import InventoryWorkspace from "./components/InventoryWorkspace";

type InventoryDiscrepancy = {
  sku: string;
  product_name: string;
  online_quantity: number;
  erp_quantity: number;
  difference: number;
  status: string;
};

type IntegrationService = {
  service: string;
  status: string;
};

type IntegrationHealth = {
  status: string;
  services: IntegrationService[];
};

export const instant = false;

async function getAllInventory(): Promise<{
  items: InventoryDiscrepancy[];
  error: string | null;
}> {
  try {
    const apiUrl =
      process.env.API_BASE_URL || "http://127.0.0.1:8000";

    const response = await fetch(
      `${apiUrl}/inventory/all`,
      {
        cache: "no-store",
      }
    );

    if (!response.ok) {
      throw new Error(
        `Inventory API returned HTTP ${response.status}`
      );
    }

    const data: unknown = await response.json();

    if (!Array.isArray(data)) {
      throw new Error("Unexpected inventory API response format");
    }

    return {
      items: data as InventoryDiscrepancy[],
      error: null,
    };
  } catch (error) {
    return {
      items: [],
      error:
        error instanceof Error
          ? error.message
          : "Unable to connect to inventory API",
    };
  }
}

async function getIntegrationHealth(): Promise<IntegrationHealth> {
  try {
    const apiUrl =
      process.env.API_BASE_URL || "http://127.0.0.1:8000";

    const response = await fetch(
      `${apiUrl}/health/integrations`,
      {
        cache: "no-store",
      }
    );

    if (!response.ok) {
      throw new Error("Integration health check failed");
    }

    const data: IntegrationHealth = await response.json();

    return data;
  } catch {
    return {
      status: "unhealthy",
      services: [
        { service: "online-store", status: "unavailable" },
        { service: "erp", status: "unavailable" },
      ],
    };
  }
}

function StatusBadge({ status }: { status: string }) {
  const matched = status.toLowerCase() === "matched";

  return (
    <span
      className={`rounded-full px-3 py-1 text-xs font-medium ${
        matched
          ? "bg-green-50 text-green-700"
          : "bg-amber-50 text-amber-700"
      }`}
    >
      {status.replaceAll("_", " ")}
    </span>
  );
}

export default async function Home() {
  const [
    { items: inventory, error },
    integrationHealth,
  ] = await Promise.all([
    getAllInventory(),
    getIntegrationHealth(),
  ]);

  const discrepancyCount = inventory.filter(
    (item) => item.status.toLowerCase() === "discrepancy"
  ).length;

    const totalSkuCount = inventory.length;

  const matchedCount = inventory.filter(
    (item) => item.status.toLowerCase() === "matched"
  ).length;

  const totalDifference = inventory.reduce(
    (total, item) => total + Math.abs(item.difference),
    0
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 md:flex">
      {/* Sidebar */}
      <aside className="w-full bg-slate-950 p-6 text-white md:min-h-screen md:w-64 md:shrink-0">
        <div className="mb-10">
          <h1 className="text-2xl font-bold tracking-tight">
            CommerceOps<span className="text-blue-400"> AI</span>
          </h1>
          <p className="mt-2 text-xs text-slate-400">
            Retail Operations Platform
          </p>
        </div>

        <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
          Workspace
        </p>

        <nav className="space-y-2">
          <a
            href="/"
            className="block rounded-lg bg-blue-600 px-4 py-3 text-sm font-medium"
          >
            ◫ Dashboard
          </a>

          <a
            href="/"
            className="block rounded-lg px-4 py-3 text-sm text-slate-300 hover:bg-slate-800"
          >
            ▤ Inventory
          </a>

          <a
            href="/"
            className="block rounded-lg px-4 py-3 text-sm text-slate-300 hover:bg-slate-800"
          >
            ⇄ Integrations
          </a>

          <a
            href="/"
            className="block rounded-lg px-4 py-3 text-sm text-slate-300 hover:bg-slate-800"
          >
            ✓ Approvals
          </a>

          <a
            href="/"
            className="block rounded-lg px-4 py-3 text-sm text-slate-300 hover:bg-slate-800"
          >
            ◷ Execution History
          </a>

          <a
            href="/"
            className="block rounded-lg px-4 py-3 text-sm text-slate-300 hover:bg-slate-800"
          >
            ◎ Audit Logs
          </a>
        </nav>

        <div className="mt-12 rounded-xl border border-slate-800 bg-slate-900 p-4">
          <p className="text-sm font-semibold">CommerceOps AI</p>

          <p className="mt-1 text-xs text-slate-400">
            Development environment
          </p>

          <div className="mt-3 flex items-center gap-2 text-xs">
            <span
              className={`h-2 w-2 rounded-full ${
                error ? "bg-red-400" : "bg-green-400"
              }`}
            />

            <span className={error ? "text-red-400" : "text-green-400"}>
              {error ? "Backend unavailable" : "Backend connected"}
            </span>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <main className="min-w-0 flex-1 p-5 md:p-8">
        {/* Header */}
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold">Dashboard</h2>

            <p className="mt-1 text-sm text-slate-500">
              Overview of your retail operations
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm text-slate-600">
            Live API Data
          </div>
        </header>

        {/* API error */}
        {error && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4">
            <p className="font-semibold text-red-700">
              Unable to load inventory
            </p>

            <p className="mt-1 text-sm text-red-600">
              {error}
            </p>

            <p className="mt-2 text-xs text-red-500">
              Check that your FastAPI backend is running on port 8000.
            </p>
          </div>
        )}

        {/* KPI cards */}
        
        {/* KPI cards */}
        <section className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-sm text-slate-500">Total SKUs</p>
            <p className="mt-3 text-3xl font-bold">
              {error ? "—" : totalSkuCount}
            </p>
            <p className="mt-2 text-xs text-slate-400">
              Products across both systems
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-sm text-slate-500">Matched products</p>
            <p className="mt-3 text-3xl font-bold text-green-600">
              {error ? "—" : matchedCount}
            </p>
            <p className="mt-2 text-xs text-slate-400">
              Online and ERP quantities agree
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-sm text-slate-500">Discrepancies</p>
            <p className="mt-3 text-3xl font-bold text-amber-600">
              {error ? "—" : discrepancyCount}
            </p>
            <p className="mt-2 text-xs text-slate-400">
              Products requiring investigation
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-sm text-slate-500">
              Total quantity variance
            </p>
            <p className="mt-3 text-3xl font-bold">
              {error ? "—" : totalDifference}
            </p>
            <p className="mt-2 text-xs text-slate-400">
              Absolute units across all SKUs
            </p>
          </div>
        </section>


       <InventoryWorkspace inventory={inventory} />
       
        {/* Bottom panels */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">
                Integration health
              </h3>

              <span
                className={`rounded-full px-3 py-1 text-xs font-medium ${
                  integrationHealth.status === "healthy"
                    ? "bg-green-50 text-green-700"
                    : "bg-red-50 text-red-700"
                }`}
              >
                {integrationHealth.status}
              </span>
            </div>

            <p className="mt-1 text-xs text-slate-500">
              Live status from integration health API
            </p>

            <div className="mt-5 space-y-4">
              {integrationHealth.services.map((service) => {
                const healthy = service.status === "healthy";

                return (
                  <div
                    key={service.service}
                    className="flex items-center justify-between"
                  >
                    <span className="text-sm">
                      {service.service === "online-store"
                        ? "Online Store API"
                        : service.service === "erp"
                          ? "ERP API"
                          : service.service}
                    </span>

                    <span
                      className={`flex items-center gap-2 text-xs font-medium ${
                        healthy ? "text-green-600" : "text-red-600"
                      }`}
                    >
                      <span
                        className={`h-2 w-2 rounded-full ${
                          healthy ? "bg-green-500" : "bg-red-500"
                        }`}
                      />

                      {service.status}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
          <RecentActivity />
        </section>

        <footer className="mt-8 text-center text-xs text-slate-400">
          CommerceOps AI · Retail Operations Platform
        </footer>
      </main>
    </div>
  );
}
