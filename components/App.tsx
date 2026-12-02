'use client';

import { useCallback, useEffect, useState } from 'react';
import type { NewScreen } from '../lib/endpoint';
import { DEFAULT_SETTINGS, mergeProfiles, type ScreenProfile, type Settings } from '../lib/model';
import { clearAllCredentials, clearCredentials } from '../lib/session';
import { clearProfiles, loadProfiles, loadSettings, saveProfiles, saveSettings } from '../lib/storage';
import { uid } from '../lib/transport';
import { Dashboard } from './Dashboard';
import { Icon, LogoMark } from './Icon';
import { PairingDialog } from './PairingDialog';
import { ProfileDialog } from './ProfileDialog';
import { SettingsDialog } from './SettingsDialog';
import { Toast } from './Toast';
import { Viewer } from './Viewer';

const MAX_PANES = 9;

export default function App() {
  const [ready, setReady] = useState(false);
  const [profiles, setProfiles] = useState<ScreenProfile[]>([]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [selected, setSelected] = useState<string[]>([]);
  const [viewerProfiles, setViewerProfiles] = useState<ScreenProfile[] | null>(null);
  const [showPairing, setShowPairing] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null);

  useEffect(() => {
    const loadedProfiles = loadProfiles();
    const loadedSettings = loadSettings();
    setProfiles(loadedProfiles);
    setSettings(loadedSettings);
    setSelected(loadedProfiles.slice(0, MAX_PANES).map((profile) => profile.id));
    setReady(true);
  }, []);

  useEffect(() => {
    if (ready) saveProfiles(profiles);
  }, [profiles, ready]);

  useEffect(() => {
    if (ready) saveSettings(settings);
  }, [settings, ready]);

  useEffect(() => {
    const onPopState = () => setViewerProfiles(null);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const notify = useCallback((message: string) => {
    setToast({ id: Date.now(), message });
  }, []);

  const clearToast = useCallback(() => setToast(null), []);

  const toggleSelected = (id: string) => {
    setSelected((current) => {
      if (current.includes(id)) return current.filter((item) => item !== id);
      if (current.length >= MAX_PANES) {
        notify(`最多同时展示 ${MAX_PANES} 块画面。`);
        return current;
      }
      return [...current, id];
    });
  };

  const addProfiles = (incoming: ScreenProfile[]) => {
    const next = mergeProfiles(profiles, incoming);
    setProfiles(next);
    const incomingIds = incoming
      .map((profile) => next.find((item) => item.url === profile.url && item.fingerprint === profile.fingerprint)?.id)
      .filter((id): id is string => Boolean(id));
    setSelected((current) => [...new Set([...current, ...incomingIds])].slice(0, MAX_PANES));
    return next;
  };

  const addManual = (profile: ScreenProfile) => {
    addProfiles([profile]);
    notify('画面已添加。');
  };

  const importScreens = (screens: NewScreen[]) => {
    const now = Date.now();
    const incoming: ScreenProfile[] = screens.map((screen) => ({
      id: uid(),
      name: screen.name,
      url: screen.url,
      fingerprint: screen.fingerprint,
      gatewayName: screen.gatewayName,
      ...(screen.vncUsername ? { vncUsername: screen.vncUsername } : {}),
      createdAt: now,
    }));
    addProfiles(incoming);
    notify(`已导入 ${screens.length} 个画面。`);
  };

  const removeProfile = (id: string) => {
    const profile = profiles.find((item) => item.id === id);
    if (!profile) return;
    if (!window.confirm(`删除画面“${profile.name}”？`)) return;
    setProfiles((current) => current.filter((item) => item.id !== id));
    setSelected((current) => current.filter((item) => item !== id));
    clearCredentials(id);
    notify('画面已删除。');
  };

  const clearAll = () => {
    setProfiles([]);
    setSelected([]);
    clearProfiles();
    clearAllCredentials();
    notify('全部画面已删除。');
  };

  const start = () => {
    const list = profiles
      .filter((profile) => selected.includes(profile.id))
      .slice(0, MAX_PANES);
    if (!list.length) {
      notify('请至少选择一个画面。');
      return;
    }
    window.history.pushState({ dlink: 'viewer' }, '');
    setViewerProfiles(list);
  };

  const exit = () => {
    if (window.history.state?.dlink === 'viewer') window.history.back();
    else setViewerProfiles(null);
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

  const selectedProfiles = profiles.filter((profile) => selected.includes(profile.id));

  return (
    <>
      {viewerProfiles ? (
        <Viewer
          profiles={viewerProfiles}
          settings={settings}
          onSettingsChange={setSettings}
          onSettingsOpen={() => setShowSettings(true)}
          onExit={exit}
          notify={notify}
        />
      ) : (
        <Dashboard
          profiles={profiles}
          selected={selected}
          settings={settings}
          onToggle={toggleSelected}
          onSelectAll={() => {
            setSelected(profiles.slice(0, MAX_PANES).map((profile) => profile.id));
            if (profiles.length > MAX_PANES) notify(`已选择前 ${MAX_PANES} 块画面。`);
          }}
          onClearSelection={() => setSelected([])}
          onOpenAdd={() => setShowProfile(true)}
          onOpenImport={() => setShowPairing(true)}
          onOpenSettings={() => setShowSettings(true)}
          onRemove={removeProfile}
          onConnect={start}
          notify={notify}
        />
      )}

      {showPairing ? (
        <PairingDialog
          onClose={() => setShowPairing(false)}
          onImport={importScreens}
          notify={notify}
        />
      ) : null}
      {showProfile ? (
        <ProfileDialog onClose={() => setShowProfile(false)} onAdd={addManual} />
      ) : null}
      {showSettings ? (
        <SettingsDialog
          settings={settings}
          profiles={profiles}
          onChange={setSettings}
          onClose={() => setShowSettings(false)}
          onClearAll={clearAll}
        />
      ) : null}

      {toast ? <Toast key={toast.id} message={toast.message} onDone={clearToast} /> : null}

      {!viewerProfiles && !profiles.length ? (
        <button
          type="button"
          className="footer-badge"
          onClick={() => setShowPairing(true)}
          aria-label="导入配对"
        >
          <Icon name="shield" size={13} /> 加密配对 · 本机优先
        </button>
      ) : null}
      {!viewerProfiles ? <div className="sr-only">{selectedProfiles.length} 个画面已选中</div> : null}
    </>
  );
}
