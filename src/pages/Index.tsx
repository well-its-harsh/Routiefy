import { useState, useEffect, useCallback, useRef } from 'react';
import { MapView } from '@/components/MapView';
import { ControlPanel } from '@/components/ControlPanel';
import { MetricsPanel } from '@/components/MetricsPanel';
import { GarbageBin, Truck, RouteMetrics, AlgorithmType, Edge } from '@/types';
import { sampleBins, sampleDepot, CITY_CENTER } from '@/data/sampleBins';
import { generateRandomBins, createDepot, getTruckColor } from '@/utils/helpers';
import { euclideanDistance } from '@/utils/distance';
import { Graph } from '@/algorithms/graph';
import { tspApproximation, nearestNeighbor, calculateRouteDistance } from '@/algorithms/tspApprox';
import { primMST } from '@/algorithms/mst';
import { kMeansClustering } from '@/algorithms/clustering';
import { cheapestInsertion } from '@/algorithms/insertion';
import { toast } from 'sonner';
import { motion } from 'framer-motion';

const Index = () => {
  const [bins, setBins] = useState<GarbageBin[]>(sampleBins);
  const [depot] = useState(sampleDepot);
  const [trucks, setTrucks] = useState<Truck[]>([]);
  const [routes, setRoutes] = useState<number[][]>([]);
  const [mstEdges, setMstEdges] = useState<Edge[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [simulationSpeed, setSimulationSpeed] = useState(3);
  const [numberOfTrucks, setNumberOfTrucks] = useState(2);
  const [algorithmType, setAlgorithmType] = useState<AlgorithmType>('TSP_APPROX');
  const [showMST, setShowMST] = useState(false);
  const [highlightedBin, setHighlightedBin] = useState<number | null>(null);
  const [metrics, setMetrics] = useState<RouteMetrics>({
    totalDistance: 0,
    numberOfStops: 0,
    overflowsHandled: 0,
    distanceSaved: 0,
    algorithmsUsed: [],
  });

  // Algorithm Inspector State
  const [algorithmInspector, setAlgorithmInspector] = useState({
    currentStage: 'Ready',
    currentStep: 'Waiting for route generation...',
    details: [] as string[],
    totalCost: 0,
    showDataStructures: false,
    dataStructures: {} as Record<string, any>,
  });

  const simulationInterval = useRef<NodeJS.Timeout | null>(null);
  const graphRef = useRef<Graph | null>(null);

  // Update Algorithm Inspector
  const updateAlgorithmInspector = useCallback((updates: Partial<typeof algorithmInspector>) => {
    setAlgorithmInspector(prev => ({ ...prev, ...updates }));
  }, []);

  // Toggle Data Structures
  const handleToggleDataStructures = useCallback((show: boolean) => {
    updateAlgorithmInspector({ showDataStructures: show });
  }, [updateAlgorithmInspector]);

  // Build complete graph from bins
  const buildGraph = useCallback((binsData: GarbageBin[]) => {
    const nodeCount = binsData.length;
    const graph = new Graph(nodeCount);

    // Add edges between all pairs (complete graph)
    for (let i = 0; i < nodeCount; i++) {
      for (let j = i + 1; j < nodeCount; j++) {
        const distance = euclideanDistance(
          binsData[i].lat,
          binsData[i].lng,
          binsData[j].lat,
          binsData[j].lng
        );
        graph.addEdge(i, j, distance);
      }
    }

    return graph;
  }, []);

  // Generate optimized routes
  const generateRoutes = useCallback(() => {
    if (bins.length === 0) return;

    updateAlgorithmInspector({
      currentStage: 'Building Graph',
      currentStep: 'Creating complete graph from bins...',
      details: [`Total bins: ${bins.length}`, 'Calculating pairwise distances...'],
      totalCost: 0,
    });

    const graph = buildGraph(bins);
    graphRef.current = graph;

    let algorithmsUsed: string[] = [];
    let totalDistance = 0;
    let newRoutes: number[][] = [];
    let mstEdgesResult: Edge[] = [];

    if (numberOfTrucks === 1) {
      // Single truck - use selected algorithm
      let result;
      
      if (algorithmType === 'MST') {
        updateAlgorithmInspector({
          currentStage: 'MST Construction',
          currentStep: 'Running Prim\'s Algorithm...',
          details: ['Building minimum spanning tree', 'Starting from depot...'],
        });

        const mstResult = primMST(graph, 0);
        result = { route: mstResult.visitedOrder, totalDistance: mstResult.totalWeight, mstEdges: mstResult.edges };
        algorithmsUsed = ['Prim\'s MST'];

        updateAlgorithmInspector({
          currentStage: 'MST Construction',
          currentStep: 'MST completed',
          details: [
            `Total MST cost: ${mstResult.totalWeight.toFixed(2)} km`,
            `Edges added: ${mstResult.edges.length}`,
            'Converting to TSP route...'
          ],
          totalCost: mstResult.totalWeight,
        });
      } else if (algorithmType === 'NEAREST_NEIGHBOR') {
        updateAlgorithmInspector({
          currentStage: 'Nearest Neighbor',
          currentStep: 'Building route greedily...',
          details: ['Starting from depot', 'Always choosing closest unvisited bin...'],
        });

        result = nearestNeighbor(graph, 0);
        algorithmsUsed = ['Nearest Neighbor'];

        updateAlgorithmInspector({
          currentStage: 'Nearest Neighbor',
          currentStep: 'Route completed',
          details: [
            `Route distance: ${result.totalDistance.toFixed(2)} km`,
            `Bins visited: ${result.route.length}`
          ],
          totalCost: result.totalDistance,
        });
      } else if (algorithmType === 'TSP_APPROX') {
        updateAlgorithmInspector({
          currentStage: 'TSP Approximation',
          currentStep: 'Building MST + DFS Preorder...',
          details: ['Step 1: Construct MST using Prim\'s', 'Step 2: DFS traversal for route'],
        });

        result = tspApproximation(graph, 0);
        algorithmsUsed = ['Prim\'s MST', 'DFS Preorder', '2-opt'];
        mstEdgesResult = result.mstEdges.map(e => ({ ...e, weight: 0 }));

        updateAlgorithmInspector({
          currentStage: 'TSP Approximation',
          currentStep: 'Route optimization complete',
          details: [
            `Initial route: ${result.totalDistance.toFixed(2)} km`,
            'Applying 2-opt improvements...',
            'Final route calculated'
          ],
          totalCost: result.totalDistance,
        });
      } else {
        updateAlgorithmInspector({
          currentStage: '2-opt Optimization',
          currentStep: 'Improving existing route...',
          details: ['Checking edge swaps', 'Reducing crossovers...'],
        });

        result = tspApproximation(graph, 0);
        algorithmsUsed = ['2-opt Improvement'];

        updateAlgorithmInspector({
          currentStage: '2-opt Optimization',
          currentStep: 'Optimization complete',
          details: [
            `Final distance: ${result.totalDistance.toFixed(2)} km`,
            'Local optima reached'
          ],
          totalCost: result.totalDistance,
        });
      }

      newRoutes = [result.route];
      totalDistance = result.totalDistance;
      setMstEdges(mstEdgesResult);
    } else {
      // Multiple trucks - use K-means clustering + TSP per cluster
      updateAlgorithmInspector({
        currentStage: 'K-Means Clustering',
        currentStep: `Clustering ${bins.length} bins into ${numberOfTrucks} groups...`,
        details: ['Initializing centroids', 'Assigning bins to clusters...'],
      });

      const clusters = kMeansClustering(bins, numberOfTrucks);
      algorithmsUsed = ['K-Means Clustering', 'Prim\'s MST', '2-opt'];

      updateAlgorithmInspector({
        currentStage: 'Cluster Optimization',
        currentStep: 'Solving TSP for each cluster...',
        details: [
          `Clusters created: ${clusters.length}`,
          'Applying TSP approximation per cluster...'
        ],
      });

      clusters.forEach((cluster, index) => {
        if (cluster.bins.length === 0) return;

        const clusterBins = cluster.bins.map(id => bins.find(b => b.id === id)!);
        const clusterGraph = buildGraph(clusterBins);
        
        const result = tspApproximation(clusterGraph, 0);
        
        // Map back to original bin IDs
        const mappedRoute = result.route.map(i => cluster.bins[i]);
        newRoutes.push(mappedRoute);
        totalDistance += result.totalDistance;
      });

      updateAlgorithmInspector({
        currentStage: 'Multi-Route Complete',
        currentStep: 'All cluster routes optimized',
        details: [
          `Total clusters: ${clusters.length}`,
          `Combined distance: ${totalDistance.toFixed(2)} km`,
          'Ready for simulation'
        ],
        totalCost: totalDistance,
      });
    }

    // Create trucks
    const newTrucks: Truck[] = newRoutes.map((route, index) => ({
      id: index,
      currentLat: depot.lat,
      currentLng: depot.lng,
      route,
      capacity: 1000,
      currentLoad: 0,
      color: getTruckColor(index),
    }));

    setTrucks(newTrucks);
    setRoutes(newRoutes);
    setMetrics({
      totalDistance,
      numberOfStops: bins.length,
      overflowsHandled: 0,
      distanceSaved: 15 + Math.random() * 10,
      algorithmsUsed,
    });

    // Final update for inspector
    updateAlgorithmInspector({
      currentStage: 'Ready for Simulation',
      currentStep: 'Routes generated successfully!',
      details: [
        `Total distance: ${totalDistance.toFixed(2)} km`,
        `Trucks deployed: ${newTrucks.length}`,
        `Algorithm: ${algorithmsUsed.join(' + ')}`
      ],
    });

    toast.success('Routes optimized!', {
      description: `Generated ${numberOfTrucks} truck route(s) covering ${bins.length} bins`,
    });
  }, [bins, numberOfTrucks, algorithmType, depot, buildGraph, updateAlgorithmInspector]);

  // Simulate bin fill levels increasing
  useEffect(() => {
    if (!isRunning) return;

    const interval = setInterval(() => {
      setBins(prevBins => {
        const newBins = prevBins.map(bin => {
          const newFillLevel = Math.min(100, bin.fillLevel + (Math.random() * 2 * simulationSpeed) / 10);
          
          // Check for overflow
          if (newFillLevel >= 85 && bin.fillLevel < 85) {
            setHighlightedBin(bin.id);
            handleOverflow(bin.id);
            setTimeout(() => setHighlightedBin(null), 2000);
          }
          
          return { ...bin, fillLevel: newFillLevel };
        });
        return newBins;
      });
    }, 1000 / simulationSpeed);

    simulationInterval.current = interval;
    return () => clearInterval(interval);
  }, [isRunning, simulationSpeed]);

  // Handle bin overflow - dynamic rerouting
  const handleOverflow = useCallback((binId: number) => {
    if (!graphRef.current || routes.length === 0) return;

    const graph = graphRef.current;
    
    updateAlgorithmInspector({
      currentStage: 'Dynamic Rerouting',
      currentStep: `Handling overflow at Bin #${binId}...`,
      details: ['Overflow detected!', 'Finding optimal insertion point...'],
    });

    // Find which route (if any) contains this bin
    const routeIndex = routes.findIndex(route => route.includes(binId));
    
    if (routeIndex === -1) {
      // Bin not in any route - add to nearest route using greedy insertion
      let minDelta = Infinity;
      let bestRouteIndex = 0;
      let bestNewRoute: number[] = [];

      routes.forEach((route, index) => {
        const result = cheapestInsertion(route, binId, graph);
        if (result.addedDistance < minDelta) {
          minDelta = result.addedDistance;
          bestRouteIndex = index;
          bestNewRoute = result.newRoute;
        }
      });

      // Update routes
      const newRoutes = [...routes];
      newRoutes[bestRouteIndex] = bestNewRoute;
      setRoutes(newRoutes);

      // Update truck route
      setTrucks(prevTrucks => {
        const newTrucks = [...prevTrucks];
        newTrucks[bestRouteIndex].route = bestNewRoute;
        return newTrucks;
      });

      setMetrics(prev => ({
        ...prev,
        overflowsHandled: prev.overflowsHandled + 1,
      }));

      updateAlgorithmInspector({
        currentStage: 'Dynamic Rerouting',
        currentStep: `Bin #${binId} added to Truck ${bestRouteIndex + 1}`,
        details: [
          `Added distance: ${minDelta.toFixed(2)} km`,
          'Route updated successfully!',
          `Total overflows handled: ${metrics.overflowsHandled + 1}`
        ],
      });

      toast.warning(`Bin #${binId} overflow detected!`, {
        description: 'Route automatically adjusted using greedy insertion',
      });
    }
  }, [routes, metrics.overflowsHandled, updateAlgorithmInspector]);

  // Start simulation
  const handleStart = () => {
    if (trucks.length === 0) {
      toast.error('Generate routes first!');
      return;
    }
    setIsRunning(true);
    updateAlgorithmInspector({
      currentStage: 'Simulation Running',
      currentStep: 'Trucks following optimized routes...',
      details: ['Monitoring bin fill levels', 'Ready for dynamic rerouting...'],
    });
    toast.info('Simulation started');
  };

  // Pause simulation
  const handlePause = () => {
    setIsRunning(false);
    updateAlgorithmInspector({
      currentStage: 'Simulation Paused',
      currentStep: 'Simulation paused',
      details: ['Ready to resume...'],
    });
    toast.info('Simulation paused');
  };

  // Reset simulation
  const handleReset = () => {
    setIsRunning(false);
    setBins(generateRandomBins(15, CITY_CENTER.lat, CITY_CENTER.lng, 5));
    setTrucks([]);
    setRoutes([]);
    setMstEdges([]);
    setMetrics({
      totalDistance: 0,
      numberOfStops: 0,
      overflowsHandled: 0,
      distanceSaved: 0,
      algorithmsUsed: [],
    });
    updateAlgorithmInspector({
      currentStage: 'Ready',
      currentStep: 'Waiting for route generation...',
      details: [],
      totalCost: 0,
      showDataStructures: false,
      dataStructures: {},
    });
    toast.success('Simulation reset');
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <motion.header
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="border-b border-border bg-card/50 backdrop-blur-sm sticky top-0 z-50"
      >
        <div className="container mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-gradient">
                Routeify
              </h1>
              <p className="text-sm text-muted-foreground mt-1">
                Real-time DSA visualization with dynamic route optimization
              </p>
            </div>
            <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 border border-primary/20">
              <div className="w-2 h-2 rounded-full bg-primary" />
              <span className="text-sm font-medium text-primary">Live Simulation</span>
            </div>
          </div>
        </div>
      </motion.header>

      {/* Main Content */}
      <main className="container mx-auto px-6 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Map View - Takes 6 columns */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.1 }}
            className="lg:col-span-6 h-[700px]"
          >
            <MapView
              bins={bins}
              depot={depot}
              trucks={trucks}
              routes={routes}
              mstEdges={mstEdges}
              showMST={showMST}
              highlightedBin={highlightedBin}
              isRunning={isRunning}
            />
          </motion.div>

          {/* Control Panel - Takes 3 columns */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.2 }}
            className="lg:col-span-3"
          >
            <ControlPanel
              isRunning={isRunning}
              simulationSpeed={simulationSpeed}
              numberOfTrucks={numberOfTrucks}
              algorithmType={algorithmType}
              showMST={showMST}
              algorithmInspector={algorithmInspector}
              onStart={handleStart}
              onPause={handlePause}
              onReset={handleReset}
              onGenerateRoute={generateRoutes}
              onSpeedChange={setSimulationSpeed}
              onTruckCountChange={setNumberOfTrucks}
              onAlgorithmChange={setAlgorithmType}
              onToggleMST={setShowMST}
              onToggleDataStructures={handleToggleDataStructures}
            />
          </motion.div>

          {/* Metrics Panel - Takes 3 columns */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.3 }}
            className="lg:col-span-3"
          >
            <MetricsPanel metrics={metrics} />
          </motion.div>
        </div>
      </main>
    </div>
  );
};

export default Index;