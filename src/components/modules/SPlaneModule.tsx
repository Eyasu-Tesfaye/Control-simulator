import React from 'react';
import { ModuleSlotCard } from './ModuleSlotCard';

interface SPlaneModuleProps {
  isHighlighted?: boolean;
  onSelect?: () => void;
  className?: string;
}

export const SPlaneModule: React.FC<SPlaneModuleProps> = ({
  isHighlighted,
  onSelect,
  className,
}) => {
  return (
    <ModuleSlotCard
      indexLabel="03."
      title="s-Plane Pole Map"
      description="Complex s-plane visualization of Re(s) vs. Im(s), LHP/RHP regions, and numerical poles."
      plannedInputs={[
        'Re(s) vs. Im(s) Plot',
        'LHP / jω / RHP Zones',
        'Exact Pole Coordinates',
      ]}
      isHighlighted={isHighlighted}
      onSelect={onSelect}
      className={className}
    />
  );
};
