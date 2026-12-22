import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { ErrorBoundary, Notice } from './app/ErrorBoundary';
import { restore } from './persistence/saveManager';
import './styles/index.css';

const hasWebGL = () => {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!gl;
  } catch {
    return false;
  }
};

async function boot() {
  const root = createRoot(document.getElementById('root')!);
  if (!hasWebGL()) {
    root.render(
      <Notice title="This sky needs WebGL">
        Little Cosmos draws its worlds in 3D, and this browser can't. Try a recent version of Chrome, Safari, Edge or
        Firefox with hardware acceleration switched on.
      </Notice>,
    );
    return;
  }
  const returning = await restore('autosave', { keepPrevious: false });
  root.render(<ErrorBoundary><App returning={returning} /></ErrorBoundary>);
}
void boot();
