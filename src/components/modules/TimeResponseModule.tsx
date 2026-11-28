import React from 'react';
import { ModuleSlotCard } from './ModuleSlotCard';

interface TimeResponseModuleProps {
  isHighlighted?: boolean;
  onSelect?: () => void;
  className?: string;
}

export const TimeResponseModule: React.FC<TimeResponseModuleProps> = ({
  isHighlighted,
  onSelect,
  className,
}) => {
  return (
    <ModuleSlotCard
      indexLabel="04."
      title="Time-Domain Response"
      description="Interactive time-response plot comparing system output y(t) against reference r(t)."
      plannedInputs={[
        'Output y(t) Curve',
        'Reference r(t) Overlay',
        'Adjustable Time Window',
      ]}
      isHighlighted={isHighlighted}
      onSelect={onSelect}
      className={className}
    />
  );
};
