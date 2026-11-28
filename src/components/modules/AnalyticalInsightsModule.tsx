import React from 'react';
import { ModuleSlotCard } from './ModuleSlotCard';

interface AnalyticalInsightsModuleProps {
  isHighlighted?: boolean;
  onSelect?: () => void;
  className?: string;
}

export const AnalyticalInsightsModule: React.FC<AnalyticalInsightsModuleProps> = ({
  isHighlighted,
  onSelect,
  className,
}) => {
  return (
    <ModuleSlotCard
      indexLabel="05."
      title="Analytical Connection & Metrics"
      description="Rise time, settling time, overshoot, steady-state error, and pole-to-response notes."
      plannedInputs={[
        'tᵣ · tₛ · tₚ · %OS · e_ss',
        'Stability & Oscillation',
        'Pole-Response Insights',
      ]}
      isHighlighted={isHighlighted}
      onSelect={onSelect}
      className={className}
    />
  );
};
