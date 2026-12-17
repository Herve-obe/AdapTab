// Keeps a failing screen from taking the whole application down (section 9.2).

import { Component, type ReactNode } from 'react';

interface Props {
  title: string;
  body: string;
  retry: string;
  children: ReactNode;
}

export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="page">
        <div className="card" role="alert">
          <h1>{this.props.title}</h1>
          <p>{this.props.body}</p>
          <div>
            <button type="button" className="btn btn-primary" onClick={() => this.setState({ failed: false })}>
              {this.props.retry}
            </button>
          </div>
        </div>
      </div>
    );
  }
}
