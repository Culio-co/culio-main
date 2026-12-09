"use client"

import { useMemo, useState } from "react"
import { Background, BackgroundVariant, Controls, Handle, MarkerType, Position, ReactFlow, type Connection, type Edge, type EdgeChangeset, type Node, type NodeChangeset, type NodeProps } from "@xyflow/react"
import "@xyflow/react/dist/style.css"
import { BLOCK_LABELS, requiredBranches, type BlockType, type Graph, type GraphNode } from "../../../../convex/automations/graph"
import { cn } from "@/lib/utils"
import { BlockIcon, describeBlock } from "./blocks"

type BlockData = { node: GraphNode; summary: string; issue?: string; reached?: number; branches: string[] }
type BlockNode = Node<BlockData, "block">

const handleClassName = "size-2! rounded-full! border-edge! bg-card! ring-2 ring-sidebar"

function BlockCard({ data, selected }: NodeProps<BlockNode>) {
    const { node, summary, issue, reached, branches } = data
    const isTrigger = node.type === "trigger"
    return (
        <div className={cn("w-60 rounded-xl border border-edge bg-card p-3 text-left shadow-xs transition-shadow hover:shadow-sm",
            selected && "border-primary/50 ring-2 ring-primary/25", issue && "border-destructive/50")}>
            {!isTrigger && <Handle type="target" position={Position.Top} className={handleClassName} />}
            <div className="flex items-start gap-2.5">
                <BlockIcon type={node.type} className="size-7 rounded-lg" />
                <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm leading-tight font-medium">{BLOCK_LABELS[node.type as BlockType] ?? node.type}</span>
                        {reached !== undefined && reached > 0 && <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{reached.toLocaleString()} reached</span>}
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{summary}</p>
                </div>
            </div>
            {issue && <p className="mt-2 rounded-md bg-destructive/6 px-2 py-1 text-xs text-destructive">{issue}</p>}
            {branches.length > 1 && (
                <div className="mt-2.5 flex justify-around gap-1 border-t border-edge pt-2">
                    {branches.map(branch => <span key={branch} className="max-w-20 truncate text-[10px] font-medium text-muted-foreground">{branch}</span>)}
                </div>
            )}
            {branches.map((branch, index) => (
                <Handle key={branch} id={branch} type="source" position={Position.Bottom} className={handleClassName} style={{ left: `${((index + 1) / (branches.length + 1)) * 100}%` }} />
            ))}
        </div>
    )
}

const nodeTypes = { block: BlockCard }

/**
 * The editable flow (§7.6). The graph is the source of truth: moves, deletions and connections are
 * reported through `onChange`; only measured sizes and edge selection live here.
 */
export function FlowCanvas({ graph, issues, reached, selectedId, readOnly, onSelect, onChange }: {
    graph: Graph; issues: Map<string, string>; reached: Record<string, number>; selectedId: string | null; readOnly: boolean
    onSelect: (nodeId: string | null) => void; onChange: (graph: Graph) => void
}) {
    const [measured, setMeasured] = useState<Record<string, { width: number; height: number }>>({})
    const [selectedEdges, setSelectedEdges] = useState<Set<string>>(new Set())

    const nodes = useMemo<BlockNode[]>(() => graph.nodes.map(node => ({
        id: node.id, type: "block", position: node.position, selected: node.id === selectedId, deletable: !readOnly && node.type !== "trigger",
        measured: measured[node.id],
        data: { node, summary: describeBlock(node), issue: issues.get(node.id), reached: reached[node.id], branches: requiredBranches(node) },
    })), [graph.nodes, selectedId, readOnly, measured, issues, reached])

    const edges = useMemo<Edge[]>(() => graph.edges.map(edge => ({
        id: edge.id, source: edge.source, target: edge.target, sourceHandle: edge.branch ?? "default",
        label: edge.branch && edge.branch !== "default" ? edge.branch : undefined, selected: selectedEdges.has(edge.id), deletable: !readOnly,
        markerEnd: { type: MarkerType.ArrowClosed },
    })), [graph.edges, selectedEdges, readOnly])

    function onNodesChange(changeset: NodeChangeset<BlockNode>) {
        const changes = [...changeset]
        const next = changeset.applyTo(nodes)
        if (changes.some(change => change.type === "dimensions")) {
            setMeasured(Object.fromEntries(next.filter(node => node.measured?.width).map(node => [node.id, { width: node.measured!.width!, height: node.measured!.height! }])))
        }
        // A click emits "select" for the new block and "deselect" for the old one, in any order.
        const chosen = changes.find(change => change.type === "select" && change.selected)
        if (chosen) onSelect(chosen.id)
        else if (changes.some(change => change.type === "select" && !change.selected && change.id === selectedId)) onSelect(null)
        if (readOnly) return
        const removed = new Set(changes.flatMap(change => change.type === "remove" ? [change.id] : []))
        const moved = changes.some(change => change.type === "position" && change.position)
        if (removed.size === 0 && !moved) return
        const positions = new Map(next.map(node => [node.id, node.position]))
        onChange({
            nodes: graph.nodes.filter(node => !removed.has(node.id) || node.type === "trigger").map(node => {
                const position = positions.get(node.id)
                return position && (position.x !== node.position.x || position.y !== node.position.y) ? { ...node, position: { x: Math.round(position.x), y: Math.round(position.y) } } : node
            }),
            edges: graph.edges.filter(edge => !removed.has(edge.source) && !removed.has(edge.target)),
        })
    }

    function onEdgesChange(changeset: EdgeChangeset<Edge>) {
        const changes = [...changeset]
        const next = changeset.applyTo(edges)
        setSelectedEdges(new Set(next.filter(edge => edge.selected).map(edge => edge.id)))
        if (readOnly) return
        const removed = new Set(changes.flatMap(change => change.type === "remove" ? [change.id] : []))
        if (removed.size > 0) onChange({ ...graph, edges: graph.edges.filter(edge => !removed.has(edge.id)) })
    }

    function onConnect(connection: Connection) {
        if (readOnly || !connection.source || !connection.target || connection.source === connection.target) return
        const branch = connection.sourceHandle ?? "default"
        const kept = graph.edges.filter(edge => !(edge.source === connection.source && (edge.branch ?? "default") === branch))
        onChange({ ...graph, edges: [...kept, { id: `e-${connection.source}-${branch}-${connection.target}`, source: connection.source, target: connection.target, ...(branch === "default" ? {} : { branch }) }] })
    }

    return (
        <ReactFlow<BlockNode, Edge> nodes={nodes} edges={edges} nodeTypes={nodeTypes} onNodesChange={onNodesChange} onEdgesChange={onEdgesChange} onConnect={onConnect}
            onPaneClick={() => onSelect(null)} nodesDraggable={!readOnly} nodesConnectable={!readOnly} deleteKeyCode={readOnly ? null : ["Backspace", "Delete"]}
            fitView fitViewOptions={{ padding: 0.2, maxZoom: 1 }} minZoom={0.3}
            className="bg-sidebar [&_.react-flow__edge-path]:stroke-muted-foreground/45 [&_.react-flow__edge-textbg]:fill-sidebar [&_.react-flow__edge-text]:fill-muted-foreground [&_.react-flow__edge-text]:text-[11px]">
            <Background variant={BackgroundVariant.Dots} gap={16} size={1.25} color="color-mix(in oklab, var(--muted-foreground) 28%, transparent)" />
            <Controls showInteractive={false} className="overflow-hidden rounded-lg border border-edge shadow-none! [&_button]:border-edge! [&_button]:bg-card! [&_button:hover]:bg-muted!" />
        </ReactFlow>
    )
}
