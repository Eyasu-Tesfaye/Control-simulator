import React from 'react';
import { ModuleSlotCard } from './ModuleSlotCard';

interface SystemOrderModuleProps {
  isHighlighted?: boolean;
  onSelect?: () => void;
  className?: string;
}

export const SystemOrderModule: React.FC<SystemOrderModuleProps> = ({
  isHighlighted,
  onSelect,
  className,
}) => {
  return (
    <ModuleSlotCard
      indexLabel="01."
      title="System Orders & Parameter Inputs"
      description="Select 1st-, 2nd-, or 3rd-order LTI models and enter K, τ, ωₙ, ζ, or pole coefficients."
      plannedInputs={[
        'Order: 1st / 2nd / 3rd',
        'Parameters: K, τ, ωₙ, ζ, p₃',
        'Boundary Presets',
      ]}
      isHighlighted={isHighlighted}
      onSelect={onSelect}
      className={className}
    />
  );
};
