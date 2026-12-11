import { Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import ProtectedRoute from './components/common/ProtectedRoute';
import GuestRoute from './components/common/GuestRoute';
import LandingPage from './pages/LandingPage';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import BuyerDashboard from './pages/BuyerDashboard';
import SellerDashboard from './pages/SellerDashboard';
import Marketplace from './pages/Marketplace';
import MyInventory from './pages/MyInventory';
import AddInventory from './pages/AddInventory';
import EditInventory from './pages/EditInventory';
import InventoryDetails from './pages/InventoryDetails';
import Requirements from './pages/Requirements';
import CreateRequirement from './pages/CreateRequirement';
import EditRequirement from './pages/EditRequirement';
import RequirementDetails from './pages/RequirementDetails';
import MatchingResults from './pages/MatchingResults';
import InventoryMatches from './pages/InventoryMatches';
import SentRequests from './pages/SentRequests';
import ReceivedRequests from './pages/ReceivedRequests';
import RequestDetails from './pages/RequestDetails';
import OfferComparison from './pages/OfferComparison';
import Transactions from './pages/Transactions';
import BuyerTransactions from './pages/BuyerTransactions';
import SellerTransactions from './pages/SellerTransactions';
import TransactionDetails from './pages/TransactionDetails';
import Messages from './pages/Messages';
import Notifications from './pages/Notifications';
import ActivityFeed from './pages/ActivityFeed';
import AIAssistant from './pages/AIAssistant';
import Analytics from './pages/Analytics';
import Watchlist from './pages/Watchlist';
import Reviews from './pages/Reviews';
import BusinessProfile from './pages/BusinessProfile';
import Settings from './pages/Settings';
import AdminDashboard from './pages/AdminDashboard';
import AdminUsers from './pages/AdminUsers';
import AdminUserDetails from './pages/AdminUserDetails';
import AdminInventory from './pages/AdminInventory';
import AdminTransactions from './pages/AdminTransactions';
import AdminReviews from './pages/AdminReviews';
import AdminActivities from './pages/AdminActivities';

function App() {
  return (
    <>
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 4000,
          style: {
            background: '#0F172A',
            color: '#FFFFFF',
            fontSize: '0.875rem',
            borderRadius: '0.75rem',
          },
          success: {
            iconTheme: {
              primary: '#10B981',
              secondary: '#FFFFFF',
            },
          },
          error: {
            iconTheme: {
              primary: '#EF4444',
              secondary: '#FFFFFF',
            },
          },
        }}
      />

      <Routes>
        {/* Public Routes */}
        <Route path="/" element={<LandingPage />} />

        {/* Guest-Only Auth Routes (redirect authenticated users to workspace) */}
        <Route element={<GuestRoute />}>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
        </Route>

        {/* Shared Authenticated Routes */}
        <Route element={<ProtectedRoute allowedRoles={['member', 'admin']} />}>
          <Route path="/marketplace" element={<Marketplace />} />
          <Route path="/inventory/:id" element={<InventoryDetails />} />
          <Route path="/transactions/:id" element={<TransactionDetails />} />
          <Route path="/messages" element={<Messages />} />
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/activity" element={<ActivityFeed />} />
          <Route path="/ai-assistant" element={<AIAssistant />} />
          <Route path="/analytics" element={<Analytics />} />
          <Route path="/reviews" element={<Reviews />} />
          <Route path="/businesses/:sellerId/reviews" element={<Reviews />} />
          <Route path="/profile" element={<BusinessProfile />} />
          <Route path="/settings" element={<Settings />} />
        </Route>

        {/* Member-Only General Routes */}
        <Route element={<ProtectedRoute allowedRoles={['member']} />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/requests/:id" element={<RequestDetails />} />
          <Route path="/transactions" element={<Transactions />} />
        </Route>

        {/* Seller Capability Routes */}
        <Route
          element={
            <ProtectedRoute allowedRoles={['member']} requiredCapability="seller" />
          }
        >
          <Route path="/seller/dashboard" element={<SellerDashboard />} />
          <Route path="/inventory/my-listings" element={<MyInventory />} />
          <Route path="/inventory/add" element={<AddInventory />} />
          <Route path="/inventory/:id/edit" element={<EditInventory />} />
          <Route path="/matching/inventory/:inventoryId" element={<InventoryMatches />} />
          <Route path="/requests/received" element={<ReceivedRequests />} />
          <Route path="/transactions/seller" element={<SellerTransactions />} />
        </Route>

        {/* Buyer Capability Routes */}
        <Route
          element={
            <ProtectedRoute allowedRoles={['member']} requiredCapability="buyer" />
          }
        >
          <Route path="/buyer/dashboard" element={<BuyerDashboard />} />
          <Route path="/requirements" element={<Requirements />} />
          <Route path="/requirements/new" element={<CreateRequirement />} />
          <Route path="/requirements/:id" element={<RequirementDetails />} />
          <Route path="/requirements/:id/edit" element={<EditRequirement />} />
          <Route path="/matching/requirement/:requirementId" element={<MatchingResults />} />
          <Route path="/matching/:requirementId" element={<MatchingResults />} />
          <Route path="/requests/sent" element={<SentRequests />} />
          <Route
            path="/requests/requirement/:requirementId/offers"
            element={<OfferComparison />}
          />
          <Route path="/transactions/buyer" element={<BuyerTransactions />} />
          <Route path="/watchlist" element={<Watchlist />} />
        </Route>

        {/* Admin-Only Routes */}
        <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
          <Route path="/admin" element={<AdminDashboard />} />
          <Route path="/admin/users" element={<AdminUsers />} />
          <Route path="/admin/users/:id" element={<AdminUserDetails />} />
          <Route path="/admin/inventory" element={<AdminInventory />} />
          <Route path="/admin/transactions" element={<AdminTransactions />} />
          <Route path="/admin/reviews" element={<AdminReviews />} />
          <Route path="/admin/activities" element={<AdminActivities />} />
        </Route>

        {/* Fallback */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}

export default App;
