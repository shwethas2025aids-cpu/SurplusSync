import { useCallback, useState } from 'react';
import Navbar from './Navbar';
import Sidebar from './Sidebar';
import Footer from './Footer';
import SystemBanner from '../common/SystemBanner';

/**
 * Primary responsive workspace shell combining Sidebar, Navbar, dynamic SystemBanner,
 * main content region, and Footer without horizontal overflow.
 */
export default function MainLayout({
  navItems,
  activeItemId,
  onSelectItem,
  sidebarFooter = null,
  navbarRightSlot = null,
  onSystemStatusChange,
  children,
}) {
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [systemStatus, setSystemStatus] = useState('loading');

  const handleStatusChange = useCallback(
    (nextState) => {
      setSystemStatus((prev) => (prev === nextState.status ? prev : nextState.status));
      onSystemStatusChange?.(nextState);
    },
    [onSystemStatusChange]
  );

  return (
    <div className="flex min-h-screen w-full overflow-x-hidden bg-slate-50 text-slate-800">
      <Sidebar
        navItems={navItems}
        activeItemId={activeItemId}
        onSelectItem={onSelectItem}
        isCollapsed={isSidebarCollapsed}
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
        footerSlot={sidebarFooter}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Navbar
          isMobileSidebarOpen={isMobileSidebarOpen}
          onToggleMobileSidebar={() => setIsMobileSidebarOpen((prev) => !prev)}
          isSidebarCollapsed={isSidebarCollapsed}
          onToggleSidebarCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
          systemStatus={systemStatus}
          rightSlot={navbarRightSlot}
        />

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
          <div className="mb-6">
            <SystemBanner onStatusChange={handleStatusChange} />
          </div>
          {children}
        </main>

        <Footer />
      </div>
    </div>
  );
}

