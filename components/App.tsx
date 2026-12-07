'use client';

import { useCallback, useEffect, useState } from 'react';
import type { NewScreen } from '../lib/endpoint';
import { normalizeHost, splitEndpoint } from '../lib/endpoint';
import {
  DEFAULT_SETTINGS,
  mergeMachines,
  runtimeScreens,
  type MachineProfile,
  type Settings,
} from '../lib/model';
import {
  clearAllCredentials,
  clearCredentials,
  clearMachineCredentials,
  getMachineCredentials,
  setMachineCredentials,
} from '../lib/session';
import { clearMachines, loadMachines, loadSettings, saveMachines, saveSettings } from '../lib/storage';
import { discoverGateway, errorMessage, uid, verifyGatewayAccess } from '../lib/transport';
import { Home, type ConnectInput } from './Home';
import { Icon, LogoMark } from './Icon';
import { PairingDialog } from './PairingDialog';
import { SettingsDialog } from './SettingsDialog';
import { ShortcutEditor } from './ShortcutEditor';
import { Toast } from './Toast';
import { UnlockDialog } from './UnlockDialog';
import { Viewer } from './Viewer';

interface ViewerState {
  machine: MachineProfile;
  screens: ReturnType<typeof runtimeScreens>;
  gateway?: { username: string; password: string };
}

function parseAddress(host: string, port: number): { host: string; port: number } {
  const clean = host.trim().replace(/^https?:\/\//i, '').replace(/\/$/, '');
  const ipv6 = clean.startsWith('[') || (clean.match(/:/g)?.length ?? 0) > 1;
  if (!ipv6) {
    const match = clean.match(/^([^:]+):(\d{1,5})$/);
    if (match) return { host: normalizeHost(match[1]), port: Number(match[2]) };
  }
  return { host: normalizeHost(clean), port };
}

export default function App() {
  const [ready, setReady] = useState(false);
  const [machines, setMachines] = useState<MachineProfile[]>([]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [viewer, setViewer] = useState<ViewerState | null>(null);
  const [busy, setBusy] = useState(false);
  const [connectingMachine, setConnectingMachine] = useState<string | null>(null);
  const [unlockMachine, setUnlockMachine] = useState<MachineProfile | null>(null);
  const [showPairing, setShowPairing] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null);

  useEffect(() => {
    setMachines(loadMachines());
    setSettings(loadSettings());
    setReady(true);
  }, []);

  useEffect(() => {
    if (ready) saveMachines(machines);
  }, [machines, ready]);

  useEffect(() => {
    if (ready) saveSettings(settings);
  }, [settings, ready]);

  useEffect(() => {
    const onPopState = () => setViewer(null);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const notify = useCallback((message: string) => {
    setToast({ id: Date.now(), message });
  }, []);

  const clearToast = useCallback(() => setToast(null), []);

  const openViewer = useCallback((state: ViewerState) => {
    window.history.pushState({ dlink: 'viewer' }, '');
    setViewer(state);
  }, []);

  const saveLoginMachine = useCallback(
    async (
      base: Pick<MachineProfile, 'id' | 'name' | 'host' | 'port'>,
      username: string,
      password: string,
      pinnedFingerprint?: string,
    ): Promise<MachineProfile> => {
      const info = await discoverGateway(base.host, base.port, pinnedFingerprint);
      const machine: MachineProfile = {
        id: base.id,
        name: base.name || (info.name === 'DLink' ? base.host : info.name),
        host: base.host,
        port: base.port,
        fingerprint: info.fingerprint,
        username,
        kind: 'login',
        screens: info.screens.map((screen) => ({ name: screen.name, path: screen.path })),
        createdAt: Date.now(),
      };
      await verifyGatewayAccess(machine, password);
      const next = mergeMachines(machines, [machine]);
      setMachines(next);
      setMachineCredentials(machine.id, { username, password });
      const saved = next.find((item) => item.id === machine.id) ?? machine;
      return saved;
    },
    [machines],
  );

  const connectForm = async (input: ConnectInput) => {
    const address = parseAddress(input.host, input.port);
    const existing = machines.find(
      (machine) => machine.kind === 'login' && machine.host === address.host && machine.port === address.port,
    );
    const known = existing ?? machines.find(
      (machine) => machine.host === address.host && machine.port === address.port,
    );
    setBusy(true);
    try {
      const machine = await saveLoginMachine(
        {
          id: existing?.id ?? uid(),
          name: existing?.name ?? '',
          host: address.host,
          port: address.port,
        },
        input.username,
        input.password,
        known?.fingerprint,
      );
      openViewer({
        machine,
        screens: runtimeScreens(machine),
        gateway: { username: input.username, password: input.password },
      });
      notify(`已连接 ${machine.name}`);
    } finally {
      setBusy(false);
    }
  };

  const connectMachine = (machine: MachineProfile) => {
    if (machine.kind === 'pairing') {
      const screens = runtimeScreens(machine);
      if (!screens.length) {
        notify('这台电脑没有可用画面。');
        return;
      }
      openViewer({ machine, screens });
      return;
    }
    const credentials = getMachineCredentials(machine.id);
    if (!credentials) {
      setUnlockMachine(machine);
      return;
    }
    setConnectingMachine(machine.id);
    void (async () => {
      try {
        const saved = await saveLoginMachine(
          { id: machine.id, name: machine.name, host: machine.host, port: machine.port },
          credentials.username ?? machine.username,
          credentials.password,
          machine.fingerprint,
        );
        openViewer({
          machine: saved,
          screens: runtimeScreens(saved),
          gateway: { username: credentials.username ?? saved.username, password: credentials.password },
        });
      } catch (cause) {
        clearMachineCredentials(machine.id);
        notify(errorMessage(cause));
        setUnlockMachine(machine);
      } finally {
        setConnectingMachine(null);
      }
    })();
  };

  const unlock = async (username: string, password: string) => {
    if (!unlockMachine) return;
    const machine = await saveLoginMachine(
      {
        id: unlockMachine.id,
        name: unlockMachine.name,
        host: unlockMachine.host,
        port: unlockMachine.port,
      },
      username,
      password,
      unlockMachine.fingerprint,
    );
    setUnlockMachine(null);
    openViewer({
      machine,
      screens: runtimeScreens(machine),
      gateway: { username, password },
    });
  };

  const removeMachine = (machine: MachineProfile) => {
    if (!window.confirm(`删除“${machine.name}”？`)) return;
    setMachines((current) => current.filter((item) => item.id !== machine.id));
    clearMachineCredentials(machine.id);
    for (const screen of runtimeScreens(machine)) clearCredentials(screen.id);
    notify('已删除。');
  };

  const clearAll = () => {
    setMachines([]);
    clearMachines();
    clearAllCredentials();
    notify('全部电脑已删除。');
  };

  const importPairing = (screens: NewScreen[]) => {
    const groups = new Map<string, MachineProfile>();
    const now = Date.now();
    for (const screen of screens) {
      const parts = splitEndpoint(screen.url);
      const key = `${parts.host}:${parts.port}|${screen.fingerprint}|${screen.gatewayName}`;
      const existing = machines.find((machine) => {
        if (machine.kind !== 'pairing') return false;
        const first = machine.screens[0];
        return machine.host === parts.host && machine.port === parts.port && machine.fingerprint === screen.fingerprint
          && Boolean(first?.url);
      });
      const group = groups.get(key) ?? {
        id: existing?.id ?? uid(),
        name: screen.gatewayName || parts.host,
        host: parts.host,
        port: parts.port,
        fingerprint: screen.fingerprint,
        username: '',
        kind: 'pairing' as const,
        screens: [],
        createdAt: existing?.createdAt ?? now,
      };
      group.screens.push({
        name: screen.name,
        url: screen.url,
        ...(screen.vncUsername ? { vncUsername: screen.vncUsername } : {}),
      });
      groups.set(key, group);
    }
    const next = mergeMachines(machines, [...groups.values()]);
    setMachines(next);
    notify(`已导入 ${screens.length} 个画面。`);
  };

  const exit = () => {
    if (window.history.state?.dlink === 'viewer') window.history.back();
    else setViewer(null);
  };

  if (!ready) {
    return (
      <div className="boot">
        <LogoMark size={54} />
        <div className="boot-bar">
          <span />
        </div>
        <p>正在加载本地配置…</p>
      </div>
    );
  }

  return (
    <>
      {viewer ? (
        <Viewer
          machine={viewer.machine}
          screens={viewer.screens}
          gateway={viewer.gateway}
          settings={settings}
          onSettingsChange={setSettings}
          onSettingsOpen={() => setShowSettings(true)}
          onShortcutsOpen={() => setShowShortcuts(true)}
          onExit={exit}
          notify={notify}
        />
      ) : (
        <Home
          machines={machines}
          busy={busy}
          connectingMachine={connectingMachine}
          onConnectForm={connectForm}
          onConnectMachine={connectMachine}
          onRemove={removeMachine}
          onOpenPairing={() => setShowPairing(true)}
          onOpenSettings={() => setShowSettings(true)}
        />
      )}

      {showPairing ? (
        <PairingDialog onClose={() => setShowPairing(false)} onImport={importPairing} notify={notify} />
      ) : null}
      {unlockMachine ? (
        <UnlockDialog
          machine={unlockMachine}
          onClose={() => setUnlockMachine(null)}
          onUnlock={unlock}
        />
      ) : null}
      {showSettings ? (
        <SettingsDialog
          settings={settings}
          machines={machines}
          onChange={setSettings}
          onOpenShortcuts={() => {
            setShowSettings(false);
            setShowShortcuts(true);
          }}
          onClose={() => setShowSettings(false)}
          onClearAll={clearAll}
        />
      ) : null}
      {showShortcuts ? (
        <ShortcutEditor
          modKey={settings.modKey}
          localMod={settings.localMod}
          shortcuts={settings.customShortcuts}
          onSave={(customShortcuts) => setSettings((current) => ({ ...current, customShortcuts }))}
          onClose={() => setShowShortcuts(false)}
        />
      ) : null}

      {toast ? <Toast key={toast.id} message={toast.message} onDone={clearToast} /> : null}

      {!viewer && !machines.length ? (
        <button type="button" className="footer-badge" onClick={() => setShowPairing(true)} aria-label="导入配对">
          <Icon name="shield" size={13} /> 加密连接 · 本机优先
        </button>
      ) : null}
    </>
  );
}
