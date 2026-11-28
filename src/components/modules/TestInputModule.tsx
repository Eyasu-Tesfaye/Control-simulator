import React from 'react';
import { ModuleSlotCard } from './ModuleSlotCard';

interface TestInputModuleProps {
  isHighlighted?: boolean;
  onSelect?: () => void;
  className?: string;
}

export const TestInputModule: React.FC<TestInputModuleProps> = ({
  isHighlighted,
  onSelect,
  className,
}) => {
  return (
    <ModuleSlotCard
      indexLabel="02."
      title="Standard Test Signals"
      description="Choose excitation input r(t): Impulse δ(t), Step u(t), Ramp t·u(t), or Parabolic ½t²·u(t)."
      plannedInputs={[
        'Impulse δ(t)',
        'Step u(t)',
        'Ramp t·u(t)',
        'Parabolic ½t²·u(t)',
      ]}
      isHighlighted={isHighlighted}
      onSelect={onSelect}
      className={className}
    />
  );
};
