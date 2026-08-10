import React from 'react';
import { TopAppBar } from './TopAppBar';
import { NavigationBar, NavigationRail } from './Navigation';
import { cn } from "@/lib/utils";

interface M3LayoutProps {
  children: React.ReactNode;
  title?: string;
}

const navItems = [
  { icon: 'dashboard', label: 'Overview', path: '/admin' },
  { icon: 'auto_awesome', label: 'Generate', path: '/admin/arrango-gen' },
  { icon: 'groups', label: 'Staff', path: '/admin/teachers' },
  { icon: 'settings', label: 'Settings', path: '/admin/settings' },
];

export const M3Layout: React.FC<M3LayoutProps> = ({ children, title = "KVS Arrango" }) => {
  return (
    <div className="min-h-screen bg-surface-container-low text-on-surface selection:bg-primary-container selection:text-on-primary-container">
      <TopAppBar title={title} />
      
      <NavigationRail items={navItems} />
      
      <main className="pt-16 md:pl-24 pb-20 md:pb-0">
        <div className="p-4 md:p-6 lg:p-8 max-w-7xl mx-auto animate-fade-in">
          {children}
        </div>
      </main>

      <NavigationBar items={navItems} />
    </div>
  );
};
