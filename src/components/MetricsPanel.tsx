import { Card } from '@/components/ui/card';
import { RouteMetrics } from '@/types';
import { formatDistance } from '@/utils/helpers';
import { motion } from 'framer-motion';
import { TrendingDown, MapPin, AlertTriangle, Cpu } from 'lucide-react';

interface MetricsPanelProps {
  metrics: RouteMetrics;
}

export function MetricsPanel({ metrics }: MetricsPanelProps) {
  const metricItems = [
    {
      label: 'Total Distance',
      value: formatDistance(metrics.totalDistance),
      icon: MapPin,
      color: 'text-primary',
      bgColor: 'bg-primary/10',
    },
    {
      label: 'Number of Stops',
      value: metrics.numberOfStops.toString(),
      icon: MapPin,
      color: 'text-accent',
      bgColor: 'bg-accent/10',
    },
    {
      label: 'Overflows Handled',
      value: metrics.overflowsHandled.toString(),
      icon: AlertTriangle,
      color: 'text-destructive',
      bgColor: 'bg-destructive/10',
    },
    {
      label: 'Distance Saved',
      value: `${metrics.distanceSaved.toFixed(1)}%`,
      icon: TrendingDown,
      color: 'text-success',
      bgColor: 'bg-success/10',
    },
  ];

  return (
    <Card className="p-6 bg-card border-border">
      <div className="space-y-6">
        {/* Header */}
        <div>
          <h2 className="text-2xl font-bold text-gradient mb-2">
            Performance Metrics
          </h2>
          <p className="text-sm text-muted-foreground">
            Real-time optimization statistics
          </p>
        </div>

        {/* Metrics Grid */}
        <div className="grid grid-cols-2 gap-4">
          {metricItems.map((item, index) => (
            <motion.div
              key={item.label}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.1 }}
            >
              <div className="p-4 rounded-lg bg-muted/30 border border-border hover:border-primary/50 transition-colors">
                <div className="flex items-start justify-between mb-2">
                  <div className={`p-2 rounded-lg ${item.bgColor}`}>
                    <item.icon className={`h-4 w-4 ${item.color}`} />
                  </div>
                </div>
                <div className="text-2xl font-bold mb-1">{item.value}</div>
                <div className="text-xs text-muted-foreground">{item.label}</div>
              </div>
            </motion.div>
          ))}
        </div>

        {/* Algorithms Used */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-semibold">Algorithms Active</h3>
          </div>
          <div className="flex flex-wrap gap-2">
            {metrics.algorithmsUsed.map((algo, index) => (
              <motion.div
                key={algo}
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: index * 0.05 }}
                className="px-3 py-1.5 rounded-full bg-primary/20 text-primary text-xs font-medium border border-primary/30"
              >
                {algo}
              </motion.div>
            ))}
          </div>
        </div>

        {/* Complexity Analysis */}
        <div className="p-4 rounded-lg bg-gradient-to-br from-primary/5 to-accent/5 border border-border">
          <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
            <Cpu className="h-4 w-4" />
            Complexity Analysis
          </h3>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">MST (Prim's):</span>
              <code className="px-2 py-1 rounded bg-muted text-foreground">
                O(E log V)
              </code>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">TSP (2-opt):</span>
              <code className="px-2 py-1 rounded bg-muted text-foreground">
                O(n²)
              </code>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">Dijkstra's:</span>
              <code className="px-2 py-1 rounded bg-muted text-foreground">
                O(E log V)
              </code>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">Reroute (Greedy):</span>
              <code className="px-2 py-1 rounded bg-muted text-foreground">
                O(n)
              </code>
            </div>
          </div>
        </div>

        {/* Status Indicator */}
        <div className="flex items-center justify-center gap-2 p-3 rounded-lg bg-success/10 border border-success/30">
          <div className="w-2 h-2 rounded-full bg-success animate-pulse-slow" />
          <span className="text-sm font-medium text-success">
            System Operational
          </span>
        </div>
      </div>
    </Card>
  );
}
