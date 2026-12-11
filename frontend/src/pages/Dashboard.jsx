import { useAuth } from '../context/AuthContext';
import { canBuy, canSell } from '../utils/roleHelpers';
import BuyerDashboard from './BuyerDashboard';
import SellerDashboard from './SellerDashboard';
import WorkspacePlaceholder from './WorkspacePlaceholder';

/**
 * Role-aware dashboard entry page.
 * Renders BuyerDashboard for buyer-only accounts, SellerDashboard for seller-only
 * or dual-capability accounts (with cross-workspace switcher link in the header).
 */
export default function Dashboard() {
  const { user } = useAuth();

  if (canSell(user)) {
    return <SellerDashboard />;
  }

  if (canBuy(user)) {
    return <BuyerDashboard />;
  }

  return (
    <WorkspacePlaceholder
      title="Workspace Overview"
      description="Select a section from the navigation menu to get started."
    />
  );
}
