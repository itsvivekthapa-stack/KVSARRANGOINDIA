import React from 'react';
import { cn } from "@/lib/utils";

interface TopAppBarProps {
  title: string;
  onMenuClick?: () => void;
  actions?: React.ReactNode;
}

export const TopAppBar: React.FC<TopAppBarProps> = ({ title, onMenuClick, actions }) => {
  return (
    <header className="fixed top-0 left-0 right-0 h-16 px-2 flex items-center justify-between bg-surface-container text-on-surface z-50 border-b border-outline-variant md:px-4">
      <div className="flex items-center gap-1">
        <button 
          onClick={onMenuClick}
          className="w-12 h-12 flex items-center justify-center rounded-full hover:bg-on-surface hover:bg-opacity-8 transition-colors"
          aria-label="Open menu"
        >
          <span className="material-symbol">menu</span>
        </button>
        <span className="text-title-lg font-brand ml-1">{title}</span>
      </div>
      
      <div className="flex-1 max-w-[720px] mx-4 hidden md:block">
        <div className="relative flex items-center h-12 px-4 rounded-full bg-surface-container-high group transition-all focus-within:bg-surface-bright focus-within:shadow-sm">
          <span className="material-symbol text-on-surface-variant mr-3">search</span>
          <input 
            type="text" 
            placeholder="Search" 
            className="w-full bg-transparent border-none outline-none text-body-lg text-on-surface placeholder:text-on-surface-variant"
          />
        </div>
      </div>

      <div className="flex items-center gap-1">
        {actions}
        <button className="w-12 h-12 flex items-center justify-center rounded-full hover:bg-on-surface hover:bg-opacity-8 transition-colors">
          <span className="material-symbol">help</span>
        </button>
        <button className="w-12 h-12 flex items-center justify-center rounded-full hover:bg-on-surface hover:bg-opacity-8 transition-colors">
          <span className="material-symbol text-primary">account_circle</span>
        </button>
      </div>
    </header>
  );
};
