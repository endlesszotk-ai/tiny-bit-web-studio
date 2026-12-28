"use client";

/** A part loaded on demand that cannot load closes itself; the page stays. */
import { Component, type ReactNode } from "react";

export interface LazyBoundaryProps {
  onFail: () => void;
  children: ReactNode;
}

export default class LazyBoundary extends Component<LazyBoundaryProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onFail();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}
