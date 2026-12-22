import { Component, type ReactNode } from 'react';
import { Button } from '../components/ui/Button';

export function Notice({ title, children, action }: { title: string; children: ReactNode; action?: boolean }) {
  return (
    <main role="alert" className="grid h-full place-items-center bg-void p-6 text-center">
      <div className="max-w-md">
        <h1 className="text-4xl">{title}</h1>
        <p className="mt-4 text-soft">{children}</p>
        {action && <Button tone="primary" className="mt-6" onClick={() => location.reload()}>Reload</Button>}
      </div>
    </main>
  );
}

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  override render() {
    return this.state.failed
      ? <Notice title="The stars went out" action>Something went wrong while drawing your universe. Reloading brings back your last autosave.</Notice>
      : this.props.children;
  }
}
