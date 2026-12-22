
import { useEffect, useRef, useState, useCallback } from 'react'
import { useQuery, useMutation } from '@tanstack/react-query'
import { Sigma } from 'sigma'
import Graph from 'graphology'
import forceAtlas2 from 'graphology-layout-forceatlas2'

import {
  getGraph,
  runPagerank,
  explainNode,
  getYearRange
} from '../api/client'

import {
  Network,
  Zap,
  Clock,
  Info,
  X,
  Loader2,
  RefreshCw,
  ZoomIn,
  ZoomOut,
  RotateCcw
} from 'lucide-react'

import toast from 'react-hot-toast'
import clsx from 'clsx'

const NODE_COLORS: Record<string, string> = {
  paper: '#3B82F6',
  author: '#8B5CF6',
  keyword: '#22D3EE',
  method: '#10B981',
}

type Mode = 'graph' | 'timeline'

export default function GraphPage() {
  const containerRef = useRef<HTMLDivElement>(null)
  const sigmaRef = useRef<Sigma | null>(null)

  const [mode, setMode] = useState<Mode>('graph')
  const [selectedYear, setYear] = useState<number>(2024)
  const [debouncedYear, setDebouncedYear] = useState<number>(2024)
  const [selectedNode, setNode] = useState<any>(null)
  const [explanation, setExp] = useState<string>('')
  const [explaining, setExplaining] = useState(false)
  const [filterType, setFilter] = useState<string>('all')

  // Fetch available timeline years
  const { data: yearRange } = useQuery({
    queryKey: ['yearRange'],
    queryFn: getYearRange,
    staleTime: 60000,
    refetchOnWindowFocus: false,
  })

  const minYear = yearRange?.min_year ?? 2018
  const maxYear = yearRange?.max_year ?? 2024

  // Keep selected year within valid range
  useEffect(() => {
    if (!yearRange) return

    setYear(year =>
      Math.min(maxYear, Math.max(minYear, year))
    )
  }, [yearRange, minYear, maxYear])

  // Prevent repeated requests while dragging timeline
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedYear(selectedYear)
    }, 300)

    return () => clearTimeout(timer)
  }, [selectedYear])

  // Fetch graph data
  const {
    data: graphData,
    refetch,
    isLoading,
    isError,
  } = useQuery({
    queryKey: [
      'graph',
      mode === 'timeline' ? debouncedYear : null
    ],

    queryFn: () =>
      getGraph(
        mode === 'timeline'
          ? debouncedYear
          : undefined
      ),

    staleTime: 60000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    placeholderData: previousData => previousData,
  })

  // PageRank
  const pagerankMut = useMutation({
    mutationFn: runPagerank,

    onSuccess: data => {
      const title = data.top_papers?.[0]?.title

      toast.success(
        title
          ? `PageRank computed! Top: "${title.slice(0, 30)}..."`
          : 'PageRank computed successfully!'
      )

      refetch()
    },

    onError: () => {
      toast.error('Could not compute PageRank')
    },
  })

  // Build and render stable graph
  const buildGraph = useCallback(() => {
    if (!containerRef.current || !graphData) return

    // Clean up previous renderer
    sigmaRef.current?.kill()
    sigmaRef.current = null

    const g = new Graph({ multi: false })

    const nodes = graphData.nodes || []
    const edges = graphData.edges || []

    // Apply node filter and deterministic sorting
    const filtered = (
      filterType === 'all'
        ? [...nodes]
        : nodes.filter(
            (node: any) => node.type === filterType
          )
    ).sort((a: any, b: any) =>
      String(a.id).localeCompare(String(b.id))
    )

    // Add nodes with stable positions
    filtered.forEach((node: any, index: number) => {
      if (node.id == null) return

      const id = String(node.id)

      if (g.hasNode(id)) return

      const angle =
        (2 * Math.PI * index) /
        Math.max(filtered.length, 1)

      const radius = Math.max(
        100,
        Math.sqrt(filtered.length) * 30
      )

      g.addNode(id, {
        label: node.label || id,

        size: node.type === 'paper' ? 8 : 5,

        color:
          NODE_COLORS[node.type] || '#6B7280',

        x: Math.cos(angle) * radius,
        y: Math.sin(angle) * radius,

        nodeData: node,
      })
    })

    // Add edges
    edges.forEach((edge: any) => {
      const source = String(edge.source)
      const target = String(edge.target)

      if (
        !g.hasNode(source) ||
        !g.hasNode(target) ||
        source === target ||
        g.hasEdge(source, target)
      ) {
        return
      }

      g.addEdge(source, target, {
        size: 1,

        color:
          edge.type === 'CITES'
            ? '#3B82F633'
            : '#8B5CF633',
      })
    })

    // Calculate layout BEFORE displaying the graph
    // Prevents nodes from continuously dancing
    if (g.order > 1 && g.size > 0) {
      forceAtlas2.assign(g, {
        iterations: g.order > 300 ? 50 : 100,

        settings: {
          ...forceAtlas2.inferSettings(g),
          gravity: 1,
          scalingRatio: 10,
          slowDown: 5,
        },
      })
    }

    // Create Sigma renderer
    const sigma = new Sigma(
      g,
      containerRef.current,
      {
        renderEdgeLabels: false,

        defaultEdgeColor: '#1E2D4A',
        defaultNodeColor: '#3B82F6',

        labelColor: {
          color: '#E2E8F0',
        },

        labelSize: 11,
        labelWeight: '500',

        stagePadding: 40,

        // Zoom limits
        minCameraRatio: 0.05,
        maxCameraRatio: 10,
      }
    )

    // Node selection
    sigma.on('clickNode', ({ node }) => {
      const attrs = g.getNodeAttributes(node)

      setNode({
        id: node,
        ...attrs,
      })

      setExp('')
    })

    // Close node details on empty canvas click
    sigma.on('clickStage', () => {
      setNode(null)
      setExp('')
    })

    sigmaRef.current = sigma

  }, [graphData, filterType])

  // Render graph and clean up safely
  useEffect(() => {
    setNode(null)
    setExp('')

    buildGraph()

    return () => {
      sigmaRef.current?.kill()
      sigmaRef.current = null
    }
  }, [buildGraph])

  // Zoom In
  const handleZoomIn = () => {
    const camera = sigmaRef.current?.getCamera()

    if (!camera) return

    camera.animatedZoom({
      factor: 1.5,
      duration: 250,
    })
  }

  // Zoom Out
  const handleZoomOut = () => {
    const camera = sigmaRef.current?.getCamera()

    if (!camera) return

    camera.animatedUnzoom({
      factor: 1.5,
      duration: 250,
    })
  }

  // Reset graph camera
  const handleResetZoom = () => {
    sigmaRef.current?.getCamera().animatedReset({
      duration: 300,
    })
  }

  // Explain selected node
  const handleExplain = async () => {
    if (!selectedNode) return

    setExplaining(true)
    setExp('')

    try {
      const type =
        selectedNode.nodeData?.type || 'node'

      const name =
        selectedNode.label || selectedNode.id

      const res = await explainNode(
        type,
        name,
        selectedNode.id
      )

      setExp(res.explanation)

    } catch {
      setExp('Could not generate explanation.')

    } finally {
      setExplaining(false)
    }
  }

  return (
    <div className="flex flex-col h-full min-h-0">

      {/* Toolbar */}
      <div className="flex items-center gap-3 px-6 py-4 border-b border-border bg-surface/50 backdrop-blur flex-wrap">

        <h1 className="text-text font-semibold flex items-center gap-2">
          <Network
            size={18}
            className="text-accent"
          />
          Knowledge Graph
        </h1>

        {/* Graph and Timeline tabs */}
        <div className="flex gap-1 ml-4 bg-bg rounded-lg p-1">

          {(['graph', 'timeline'] as Mode[]).map(m => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={clsx(
                'px-3 py-1.5 text-sm rounded-md transition-all capitalize',

                mode === m
                  ? 'bg-accent text-white'
                  : 'text-muted hover:text-text'
              )}
            >
              {m === 'timeline' ? (
                <>
                  <Clock
                    size={13}
                    className="inline mr-1"
                  />
                  Timeline
                </>
              ) : (
                'Graph'
              )}
            </button>
          ))}

        </div>

        {/* Node filters */}
        <div className="flex gap-1">

          {[
            'all',
            'paper',
            'author',
            'keyword',
            'method'
          ].map(type => (
            <button
              key={type}
              onClick={() => setFilter(type)}
              className={clsx(
                'px-2.5 py-1 text-xs rounded-full border transition-all capitalize',

                filterType === type
                  ? 'border-accent bg-accent/10 text-accent'
                  : 'border-border text-muted hover:text-text'
              )}
            >
              {type}
            </button>
          ))}

        </div>

        {/* PageRank and Refresh */}
        <div className="ml-auto flex gap-2">

          <button
            onClick={() => pagerankMut.mutate()}
            disabled={pagerankMut.isPending}
            className="btn-ghost text-sm flex items-center gap-1.5"
          >
            {pagerankMut.isPending ? (
              <Loader2
                size={14}
                className="animate-spin"
              />
            ) : (
              <Zap size={14} />
            )}

            PageRank
          </button>

          <button
            onClick={() => refetch()}
            className="btn-ghost text-sm flex items-center gap-1.5"
          >
            <RefreshCw size={14} />
            Refresh
          </button>

        </div>
      </div>

      {/* Timeline slider */}
      {mode === 'timeline' && (
        <div className="flex items-center gap-4 px-6 py-3 bg-card border-b border-border">

          <Clock
            size={14}
            className="text-accent shrink-0"
          />

          <span className="text-xs text-muted w-24">
            Year:{' '}

            <span className="text-text font-mono font-bold">
              {selectedYear}
            </span>
          </span>

          <input
            type="range"
            min={minYear}
            max={maxYear}
            value={selectedYear}
            onChange={e =>
              setYear(Number(e.target.value))
            }
            className="flex-1 accent-blue-500 h-1.5"
          />

          <span className="text-xs text-muted font-mono">
            {minYear} → {maxYear}
          </span>

        </div>
      )}

      {/* Graph canvas and details panel */}
      <div className="flex flex-1 min-h-0 overflow-hidden relative">

        {/* Graph area */}
        <div className="relative flex-1 min-w-0 min-h-0">

          {/* Loading overlay */}
          {isLoading && (
            <div className="absolute inset-0 flex items-center justify-center bg-bg/80 z-10">

              <Loader2
                size={32}
                className="animate-spin text-accent"
              />

            </div>
          )}

          {/* Error message */}
          {isError && (
            <div className="absolute inset-0 flex items-center justify-center bg-bg/80 z-10">

              <div className="text-center space-y-3">

                <p className="text-sm text-muted">
                  Unable to load the knowledge graph.
                </p>

                <button
                  onClick={() => refetch()}
                  className="btn-primary text-sm"
                >
                  Try Again
                </button>

              </div>
            </div>
          )}

          {/* Sigma graph canvas */}
          <div
            ref={containerRef}
            id="sigma-container"
            className="absolute inset-0"
          />

          {/* Empty graph message */}
          {!isLoading &&
            !isError &&
            graphData &&
            !(graphData.nodes || []).some(
              (node: any) =>
                filterType === 'all' ||
                node.type === filterType
            ) && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">

                <p className="text-sm text-muted">
                  No nodes available for this selection.
                </p>

              </div>
          )}

          {/* Zoom controls */}
          <div className="absolute bottom-4 right-4 z-20 flex flex-col gap-2">

            {/* Zoom In */}
            <button
              type="button"
              onClick={handleZoomIn}
              title="Zoom In"
              aria-label="Zoom In"
              className="p-2.5 bg-card border border-border rounded-lg text-text hover:bg-accent/20 shadow-lg transition-colors"
            >
              <ZoomIn size={20} />
            </button>

            {/* Zoom Out */}
            <button
              type="button"
              onClick={handleZoomOut}
              title="Zoom Out"
              aria-label="Zoom Out"
              className="p-2.5 bg-card border border-border rounded-lg text-text hover:bg-accent/20 shadow-lg transition-colors"
            >
              <ZoomOut size={20} />
            </button>

            {/* Reset View */}
            <button
              type="button"
              onClick={handleResetZoom}
              title="Reset View"
              aria-label="Reset View"
              className="p-2.5 bg-card border border-border rounded-lg text-text hover:bg-accent/20 shadow-lg transition-colors"
            >
              <RotateCcw size={20} />
            </button>

          </div>

          {/* Graph legend */}
          <div className="absolute bottom-4 left-4 card text-xs space-y-1.5 py-3 z-10">

            {Object.entries(NODE_COLORS).map(
              ([type, color]) => (
                <div
                  key={type}
                  className="flex items-center gap-2 capitalize"
                >
                  <span
                    className="w-3 h-3 rounded-full"
                    style={{ background: color }}
                  />

                  {type}
                </div>
              )
            )}

          </div>
        </div>

        {/* Node details panel */}
        {selectedNode && (
          <div className="w-80 shrink-0 bg-surface border-l border-border overflow-y-auto animate-fade-in">

            <div className="flex items-center justify-between px-4 py-3 border-b border-border">

              <span className="font-semibold text-sm">
                Node Detail
              </span>

              <button
                onClick={() => {
                  setNode(null)
                  setExp('')
                }}
                className="text-muted hover:text-text"
              >
                <X size={16} />
              </button>

            </div>

            <div className="p-4 space-y-4">

              {/* Node type */}
              <div>
                <span
                  className={clsx(
                    'badge',

                    selectedNode.nodeData?.type === 'paper'
                      ? 'badge-blue'

                      : selectedNode.nodeData?.type === 'author'
                      ? 'badge-purple'

                      : selectedNode.nodeData?.type === 'keyword'
                      ? 'badge-blue'

                      : 'badge-green'
                  )}
                >
                  {selectedNode.nodeData?.type || 'node'}
                </span>
              </div>

              {/* Node title and year */}
              <div>

                <p className="text-text font-medium text-sm leading-snug">
                  {selectedNode.label || selectedNode.id}
                </p>

                {selectedNode.nodeData?.year && (
                  <p className="text-muted text-xs mt-1">
                    {selectedNode.nodeData.year}
                  </p>
                )}

              </div>

              {/* Authors */}
              {selectedNode.nodeData?.authors?.length > 0 && (
                <div>

                  <p className="text-xs text-muted mb-1">
                    Authors
                  </p>

                  <p className="text-sm">
                    {selectedNode.nodeData.authors.join(', ')}
                  </p>

                </div>
              )}

              {/* Keywords */}
              {selectedNode.nodeData?.keywords?.length > 0 && (
                <div>

                  <p className="text-xs text-muted mb-1.5">
                    Keywords
                  </p>

                  <div className="flex flex-wrap gap-1">

                    {selectedNode.nodeData.keywords
                      .slice(0, 8)
                      .map((keyword: string) => (
                        <span
                          key={keyword}
                          className="badge-blue"
                        >
                          {keyword}
                        </span>
                      ))}

                  </div>
                </div>
              )}

              {/* Methods */}
              {selectedNode.nodeData?.methods?.length > 0 && (
                <div>

                  <p className="text-xs text-muted mb-1.5">
                    Methods
                  </p>

                  <div className="flex flex-wrap gap-1">

                    {selectedNode.nodeData.methods.map(
                      (method: string) => (
                        <span
                          key={method}
                          className="badge-green"
                        >
                          {method}
                        </span>
                      )
                    )}

                  </div>
                </div>
              )}

              {/* Abstract */}
              {selectedNode.nodeData?.abstract && (
                <div>

                  <p className="text-xs text-muted mb-1">
                    Abstract
                  </p>

                  <p className="text-xs text-text/80 leading-relaxed line-clamp-4">
                    {selectedNode.nodeData.abstract}
                  </p>

                </div>
              )}

              {/* ELI5 Explanation */}
              <div className="pt-2 border-t border-border">

                <button
                  onClick={handleExplain}
                  disabled={explaining}
                  className="btn-primary w-full text-sm flex items-center justify-center gap-2"
                >

                  {explaining ? (
                    <>
                      <Loader2
                        size={14}
                        className="animate-spin"
                      />
                      Explaining…
                    </>
                  ) : (
                    <>
                      <Info size={14} />
                      ELI5 Explain
                    </>
                  )}

                </button>

                {explanation && (
                  <div className="mt-3 p-3 bg-bg rounded-lg border border-border text-xs text-text/90 leading-relaxed animate-fade-in">
                    {explanation}
                  </div>
                )}

              </div>

            </div>
          </div>
        )}

      </div>
    </div>
  )
}
