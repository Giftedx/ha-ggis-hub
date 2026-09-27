import './recovery.css';
import { HUB_GAME_REGISTRY } from '../games/registry';
import { doorLinkRel } from './shell';

export interface RecoveryOptions {
  readonly reload?: () => void;
}

export function attachRecoveryActions(fallback: HTMLElement, options: RecoveryOptions = {}): void {
  if (fallback.getAttribute('data-recovery') === 'true') return;
  fallback.setAttribute('data-recovery', 'true');
  fallback.setAttribute('role', 'alert');

  const recovery = document.createElement('p');
  recovery.className = 'scene-fallback-recovery';
  recovery.textContent = 'The room willnae open, but ye can still choose a door below.';

  const actions = document.createElement('div');
  actions.className = 'scene-fallback-actions';
  for (const game of HUB_GAME_REGISTRY) {
    if (game.launch.kind === 'none') continue;
    const link = document.createElement('a');
    link.className = 'scene-recovery-link';
    link.setAttribute('data-game-id', game.id);
    link.textContent = game.title;
    link.href = game.launch.target;
    link.rel = doorLinkRel(game.launch.kind);
    actions.append(link);
  }

  const reloadButton = document.createElement('button');
  reloadButton.className = 'scene-reload';
  reloadButton.type = 'button';
  reloadButton.textContent = 'Reload the bothy';
  reloadButton.addEventListener(
    'click',
    options.reload ??
      (() => {
        window.location.reload();
      })
  );
  actions.append(reloadButton);
  fallback.append(recovery, actions);
}

export function createStandaloneErrorShell(options: RecoveryOptions = {}): HTMLElement {
  const scene = document.createElement('section');
  scene.className = 'scene';
  scene.setAttribute('aria-label', 'ha.ggis hub bothy');
  scene.setAttribute('data-state', 'error');
  scene.setAttribute('aria-busy', 'false');

  const fallback = document.createElement('aside');
  fallback.className = 'scene-fallback';
  fallback.setAttribute('aria-labelledby', 'scene-fallback-title');
  const title = document.createElement('h2');
  title.id = 'scene-fallback-title';
  title.textContent = 'The bothy wouldnae light';
  fallback.append(title);
  attachRecoveryActions(fallback, options);
  scene.append(fallback);
  return scene;
}
