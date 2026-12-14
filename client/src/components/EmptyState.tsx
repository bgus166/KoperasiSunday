import React from 'react';
import { Card } from '@/components/ui/card';

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <Card className="flex flex-col items-center justify-center text-center py-12 px-6 border-dashed border-[#C9D2CC] shadow-none">
      <div className="w-12 h-12 rounded-2xl bg-[#A9C29D]/25 text-[#05110F] flex items-center justify-center mb-3">
        {icon}
      </div>
      <h4 className="text-base font-bold text-[#05110F]">{title}</h4>
      <p className="text-sm text-[#505A57] max-w-md mt-1">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </Card>
  );
}
