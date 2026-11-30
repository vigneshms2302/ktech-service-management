import React from 'react';
import {
  LayoutDashboard,
  Wrench,
  Receipt,
  Plus,
  Menu,
} from 'lucide-react';
import type { NavTabId } from './Sidebar.tsx';

interface MobileBottomNavProps {
  activeTab: NavTabId;
  onSelectTab: (tab: NavTabId) => void;
  onNewJob: () => void;
  onOpenMenu: () => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  onSelectTab,
  onNewJob,
  onOpenMenu,
}) => {
  return (
    <nav
      aria-label="Mobile Bottom Navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#181818]/95 backdrop-blur-md border-t border-[#e5e5e5] dark:border-[#2f2f2f] transition-colors duration-200"
      style={{
        paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom, 0px))',
        paddingLeft: 'max(0.5rem, env(safe-area-inset-left, 0px))',
        paddingRight: 'max(0.5rem, env(safe-area-inset-right, 0px))',
      }}
    >
      <div className="flex items-center justify-around h-14 max-w-md mx-auto px-2">
        {/* 1. Dashboard */}
        <button
          type="button"
          onClick={() => onSelectTab('dashboard')}
          aria-label="Dashboard"
          className={`flex-1 flex flex-col items-center justify-center py-1 transition-colors ${
            activeTab === 'dashboard'
              ? 'text-[#10a37f] font-semibold'
              : 'text-[#676767] dark:text-[#a0a0a0] hover:text-[#0d0d0d] dark:hover:text-white'
          }`}
          style={{ minHeight: '44px' }}
        >
          <LayoutDashboard size={20} strokeWidth={activeTab === 'dashboard' ? 2.4 : 1.8} />
          <span className="text-[10px] mt-0.5 tracking-tight">Home</span>
        </button>

        {/* 2. Repair Jobs */}
        <button
          type="button"
          onClick={() => onSelectTab('jobs')}
          aria-label="Repair Jobs"
          className={`flex-1 flex flex-col items-center justify-center py-1 transition-colors ${
            activeTab === 'jobs'
              ? 'text-[#10a37f] font-semibold'
              : 'text-[#676767] dark:text-[#a0a0a0] hover:text-[#0d0d0d] dark:hover:text-white'
          }`}
          style={{ minHeight: '44px' }}
        >
          <Wrench size={20} strokeWidth={activeTab === 'jobs' ? 2.4 : 1.8} />
          <span className="text-[10px] mt-0.5 tracking-tight">Jobs</span>
        </button>

        {/* 3. Center Elevated Action: New Job Button */}
        <div className="flex-1 flex items-center justify-center -mt-5">
          <button
            type="button"
            onClick={onNewJob}
            aria-label="Create New Repair Job Card"
            className="w-12 h-12 rounded-full bg-[#10a37f] text-white flex items-center justify-center shadow-lg shadow-emerald-500/30 hover:scale-105 active:scale-95 transition-all cursor-pointer ring-4 ring-white dark:ring-[#181818]"
            style={{ minWidth: '44px', minHeight: '44px' }}
          >
            <Plus size={24} strokeWidth={2.5} />
          </button>
        </div>

        {/* 4. Billing */}
        <button
          type="button"
          onClick={() => onSelectTab('billing')}
          aria-label="Billing and Invoices"
          className={`flex-1 flex flex-col items-center justify-center py-1 transition-colors ${
            activeTab === 'billing'
              ? 'text-[#10a37f] font-semibold'
              : 'text-[#676767] dark:text-[#a0a0a0] hover:text-[#0d0d0d] dark:hover:text-white'
          }`}
          style={{ minHeight: '44px' }}
        >
          <Receipt size={20} strokeWidth={activeTab === 'billing' ? 2.4 : 1.8} />
          <span className="text-[10px] mt-0.5 tracking-tight">Billing</span>
        </button>

        {/* 5. More / Menu Drawer */}
        <button
          type="button"
          onClick={onOpenMenu}
          aria-label="Open Full Navigation Menu"
          className="flex-1 flex flex-col items-center justify-center py-1 text-[#676767] dark:text-[#a0a0a0] hover:text-[#0d0d0d] dark:hover:text-white transition-colors"
          style={{ minHeight: '44px' }}
        >
          <Menu size={20} strokeWidth={1.8} />
          <span className="text-[10px] mt-0.5 tracking-tight">More</span>
        </button>
      </div>
    </nav>
  );
};
