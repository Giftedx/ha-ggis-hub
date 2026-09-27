import './style.css';
import { createAppModel } from './app/app';
import { installRuntimeErrorBoundary } from './app/runtime-error-boundary';
import { createShell, setSceneState } from './app/shell';
import { createMusicController } from './app/music';
import { createHubProgressStore } from './app/progress';
import { createHubSettingsStore } from './app/settings';
import { createChapKnockPlayer, createSfxController } from './app/sfx';
import { createGameLifecycleHost } from './engine/lifecycle';
import { createBothyGameModule } from './hub/bothy-module';

const appRoot = document.querySelector<HTMLElement>('#app');

if (appRoot === null) {
  throw new Error('Expected #app root element to exist.');
}

void start(appRoot);

async function start(root: HTMLElement): Promise<void> {
  let shell: ReturnType<typeof createShell> | undefined;
  let host: ReturnType<typeof createGameLifecycleHost> | undefined;
  let music: ReturnType<typeof createMusicController> | undefined;
  let sfx: ReturnType<typeof createSfxController> | undefined;
  let chapKnock: ReturnType<typeof createChapKnockPlayer> | undefined;
  let recoveryPromise: Promise<void> | undefined;

  const recover = async (error: unknown): Promise<void> => {
    console.error(error);
    boundary.destroy();
    const cleanupResults = await Promise.allSettled(
      [
        () => host?.destroy(),
        () => music?.destroy(),
        () => sfx?.destroy(),
        () => chapKnock?.destroy(),
      ].map(async (cleanup) => cleanup())
    );
    for (const result of cleanupResults) {
      if (result.status === 'rejected') console.error(result.reason);
    }

    try {
      const recovery = await import('./app/recovery');
      if (shell === undefined) {
        root.replaceChildren(recovery.createStandaloneErrorShell());
      } else {
        recovery.attachRecoveryActions(shell.fallback);
        setSceneState(shell, 'error');
      }
    } catch (recoveryError: unknown) {
      root.textContent = 'The bothy wouldnae load. Reload the page tae try again.';
      console.error(recoveryError);
    }
  };
  const beginRecovery = (error: unknown): Promise<void> => {
    recoveryPromise ??= recover(error);
    return recoveryPromise;
  };
  const boundary = installRuntimeErrorBoundary(window, (error) => {
    void beginRecovery(error);
  });

  try {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const model = createAppModel();
    shell = createShell(model);
    const settingsStore = createHubSettingsStore(getLocalStorage());
    music = createMusicController({
      button: shell.musicButton,
      audio: shell.musicAudio,
      tracks: model.music.tracks,
      settings: settingsStore,
    });
    sfx = createSfxController({ button: shell.sfxButton, settings: settingsStore });
    chapKnock = createChapKnockPlayer({ isEnabled: () => sfx?.enabled() ?? false });
    root.replaceChildren(shell.scene);

    host = createGameLifecycleHost(shell.scene);
    await host.launch(
      createBothyGameModule(shell, {
        progressStore: createHubProgressStore(getLocalStorage()),
        playChapKnock: () => {
          chapKnock?.play();
        },
      }),
      {
        launchSource: 'route',
        reducedMotion,
      }
    );
    setSceneState(shell, 'ready');
  } catch (error: unknown) {
    await beginRecovery(error);
  }
}

function getLocalStorage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}
