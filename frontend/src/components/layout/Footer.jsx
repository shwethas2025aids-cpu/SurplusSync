/**
 * Application footer displayed across the main workspace layout.
 */
export default function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white px-4 py-4 text-xs text-slate-500 sm:px-6">
      <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-2 sm:flex-row sm:items-center">
        <p className="font-medium text-slate-600">
          SurplusSync — Turn Surplus Inventory Into Business Opportunities.
        </p>
        <p>B2B Surplus Inventory Matching &amp; Trading System</p>
      </div>
    </footer>
  );
}

