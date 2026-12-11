import { useAuth } from '../context/AuthContext';
import { canBuy, canSell } from '../utils/roleHelpers';
import BuyerTransactions from './BuyerTransactions';
import SellerTransactions from './SellerTransactions';
import WorkspacePlaceholder from './WorkspacePlaceholder';

/**
 * Role-aware transactions entry page.
 */
export default function Transactions() {
  const { user } = useAuth();

  if (canBuy(user)) {
    return <BuyerTransactions />;
  }

  if (canSell(user)) {
    return <SellerTransactions />;
  }

  return (
    <WorkspacePlaceholder
      title="Transactions"
      description="Transaction management is available for buyer and seller member accounts."
    />
  );
}

