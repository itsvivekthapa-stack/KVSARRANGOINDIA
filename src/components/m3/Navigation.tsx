import React from 'react';
import { cn } from "@/lib/utils";
import { Link, useLocation } from "react-router-dom";

interface NavItem {
  icon: string;
  label: string;
  path: string;
}

interface NavigationBarProps {
  items: NavItem[];
}

export const NavigationBar: React.FC<NavigationBarProps> = ({ items }) => {
  const location = useLocation();

  return (
    <nav className="fixed bottom-0 left-0 right-0 h-20 bg-surface-container flex items-center justify-around border-t border-outline-variant z-50 md:hidden">
      {items.map((item) => {
        const isActive = location.pathname === item.path;
        return (
          <Link
            key={item.path}
            to={item.path}
            className={cn(
              "flex flex-col items-center gap-1 px-4 text-on-surface-variant",
              isActive && "text-on-surface"
            )}
          >
            <div className={cn(
              "w-16 h-8 flex items-center justify-center rounded-full transition-all duration-medium",
              isActive && "bg-secondary-container"
            )}>
              <span className={cn("material-symbol", isActive && "filled")}>
                {item.icon}
              </span>
            </div>
            <span className={cn("text-label-md font-medium", isActive && "font-bold")}>
              {item.label}
            </span>
          </Link>
        );
      })}
    </nav>
  );
};

export const NavigationRail: React.FC<{ items: NavItem[] }> = ({ items }) => {
  const location = useLocation();

  return (
    <nav className="fixed left-0 top-16 bottom-0 w-24 flex flex-col items-center py-4 bg-surface-container border-r border-outline-variant z-40 hidden md:flex">
      {items.map((item) => {
        const isActive = location.pathname === item.path;
        return (
          <Link
            key={item.path}
            to={item.path}
            className={cn(
              "w-full flex flex-col items-center gap-1 py-3 group",
              isActive ? "text-on-surface" : "text-on-surface-variant"
            )}
          >
            <div className={cn(
              "w-14 h-8 flex items-center justify-center rounded-full transition-all duration-medium group-hover:bg-on-surface group-hover:bg-opacity-8",
              isActive && "bg-secondary-container"
            )}>
              <span className={cn("material-symbol", isActive && "filled")}>
                {item.icon}
              </span>
            </div>
            <span className={cn("text-label-sm font-medium", isActive && "font-bold")}>
              {item.label}
            </span>
          </Link>
        );
      })}
    </nav>
  );
};
