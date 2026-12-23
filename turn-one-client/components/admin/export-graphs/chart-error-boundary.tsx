"use client"

import { Component, type ReactNode } from "react"

import { PanelNote } from "@/components/workbench/panel"

interface ChartErrorBoundaryProps {
  /** Changing this value resets the boundary (e.g. when switching plots). */
  resetKey?: unknown
  children: ReactNode
}

/**
 * Catches render-time exceptions thrown by individual plot components so a
 * single malformed chart shows an inline message instead of escalating to the
 * app-wide error boundary (the full-page 500).
 */
export class ChartErrorBoundary extends Component<ChartErrorBoundaryProps, { error: Error | null }> {
  state: { error: Error | null } = { error: null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error) {
    console.error("[ChartErrorBoundary] plot failed to render:", error)
  }

  componentDidUpdate(prevProps: ChartErrorBoundaryProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null })
    }
  }

  render() {
    if (this.state.error) {
      return (
        <div role="alert" className="pt-1">
          <PanelNote>This chart couldn’t be drawn: the data for this session isn’t in the shape we expect. Try another session or plot.</PanelNote>
        </div>
      )
    }
    return this.props.children
  }
}
