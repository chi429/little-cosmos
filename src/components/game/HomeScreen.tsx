import { Dialog } from '../ui/Dialog';

const IPHONE = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** For phones that won't let a page fill the screen by itself. */
export function HomeScreen() {
  const steps = [
    'Tap Save in this game’s menu, so you can bring your worlds along.',
    ...(IPHONE
      ? ['Tap Share in your browser. If you can’t see it, look in the browser’s own menu.', 'Scroll down or tap View More, choose Add to Home Screen, then tap Add.']
      : ['Open your browser’s menu.', 'Choose Add to Home screen or Install app.']),
    'Open Little Cosmos from its new icon. If your worlds aren’t there, open your saved file with Load.',
  ];
  return (
    <Dialog title="Fill the whole screen">
      <p className="text-soft">Keep Little Cosmos on your home screen, and it opens like an app, without the browser’s bars.</p>
      <ol className="mt-4 flex list-decimal flex-col gap-2 pl-5 marker:text-star">
        {steps.map((step) => <li key={step}>{step}</li>)}
      </ol>
    </Dialog>
  );
}
