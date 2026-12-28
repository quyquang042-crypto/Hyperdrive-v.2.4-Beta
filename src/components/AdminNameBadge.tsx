import React from 'react';
import { BadgeCheck } from 'lucide-react';

interface AdminNameBadgeProps {
  name: string;
  isAdmin?: boolean;
  className?: string;
  nameClassName?: string;
  compact?: boolean;
  suffix?: React.ReactNode;
}

export const AdminNameBadge: React.FC<AdminNameBadgeProps> = ({
  name,
  isAdmin = false,
  className = '',
  nameClassName = 'font-semibold text-white',
  compact = false,
  suffix,
}) => {
  return (
    <span
      data-testid={isAdmin ? 'admin-name-badge' : undefined}
      className={`inline-flex flex-col items-start min-w-0 ${
        compact ? 'leading-tight align-bottom' : 'leading-tight'
      } ${className}`}
    >
      {isAdmin && (
        <span
          data-testid="admin-gold-label"
          className={`font-black uppercase tracking-wider text-amber-400 leading-none select-none ${
            compact ? 'text-[8px] mb-0.5' : 'text-[9px] mb-0.5'
          }`}
        >
          Admin
        </span>
      )}
      <span className="inline-flex items-center gap-1 min-w-0 max-w-full">
        <span className={`truncate ${nameClassName}`}>{name}</span>
        {isAdmin && (
          <BadgeCheck
            data-testid="admin-verified-tick"
            aria-label="Verified Admin"
            className={`${compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} text-amber-400 shrink-0`}
          />
        )}
        {suffix}
      </span>
    </span>
  );
};
